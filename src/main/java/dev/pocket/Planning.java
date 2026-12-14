package dev.pocket;

import java.math.BigDecimal;
import java.time.*;
import java.security.Principal;
import java.util.List;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

record Bill(long id, String label, Category category, BigDecimal amount, int dueDay, boolean paid) {}
record Budget(Category category, BigDecimal amount) {}
record LimitForm(@NotNull Category category, @PositiveOrZero @NotNull @Digits(integer=10,fraction=2) BigDecimal amount) {}
record BillForm(@NotBlank @Size(max=60) String label, @NotNull Category category,
                @NotNull @Positive @Digits(integer=10,fraction=2) BigDecimal amount, @Min(1) @Max(31) int day) {}

@Controller
class Planning {
    private final JdbcClient db;
    private final Expenses expenses;

    Planning(JdbcClient db, Expenses expenses) {
        this.db = db;
        this.expenses = expenses;
    }

    List<Bill> bills(String user, YearMonth month) {
        return db.sql("""
            SELECT b.id,label,category,amount,due_day,
              CASE WHEN p.expense_id IS NULL THEN false ELSE true END AS paid
            FROM bills b LEFT JOIN payments p ON b.id=p.bill_id AND p.period_start=?
            WHERE b.owner_name=? AND b.starts<=? AND (b.ends IS NULL OR b.ends>?)
            ORDER BY due_day,b.id
            """).params(month.atDay(1),user,month.atDay(1),month.atDay(1)).query(Bill.class).list();
    }

    List<Budget> budgets(String user, YearMonth month) {
        return db.sql("SELECT category,amount FROM budgets WHERE owner_name=? AND period_start=? ORDER BY category")
            .params(user,month.atDay(1)).query(Budget.class).list();
    }

    @PostMapping("/budget")
    @Transactional
    String budget(Principal user, @RequestParam YearMonth month, @Valid LimitForm form) {
        if (form.category()==Category.Income) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        db.sql("DELETE FROM budgets WHERE owner_name=? AND category=? AND period_start=?")
            .params(user.getName(),form.category().name(),month.atDay(1)).update();
        if (form.amount().signum()>0)
            db.sql("INSERT INTO budgets VALUES (?,?,?,?)")
                .params(user.getName(),form.category().name(),month.atDay(1),form.amount()).update();
        return "redirect:/?view=Budgets&month="+month;
    }

    @PostMapping("/bill")
    String bill(Principal user, @RequestParam YearMonth month, @Valid BillForm form) {
        if (form.category()==Category.Income) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        db.sql("INSERT INTO bills(owner_name,label,category,amount,due_day,starts) VALUES (?,?,?,?,?,?)")
            .params(user.getName(),form.label().strip(),form.category().name(),form.amount(),form.day(),month.atDay(1)).update();
        return "redirect:/?view=Bills&month="+month;
    }

    @PostMapping("/bill/{id}/stop")
    String stop(Principal user, @PathVariable long id, @RequestParam YearMonth month) {
        int count=db.sql("UPDATE bills SET ends=? WHERE owner_name=? AND id=? AND starts<=? AND (ends IS NULL OR ends>?)")
            .params(month.atDay(1),user.getName(),id,month.atDay(1),month.atDay(1)).update();
        if(count!=1) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return "redirect:/?view=Bills&month="+month;
    }

    @Transactional
    @PostMapping("/bill/{id}/pay")
    String pay(Principal user, @PathVariable long id, @RequestParam YearMonth month) {
        if(month.isAfter(YearMonth.now())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        db.sql("SELECT id FROM bills WHERE id=? AND owner_name=? FOR UPDATE").params(id,user.getName())
            .query(Long.class).optional().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
        Bill b=bills(user.getName(),month).stream().filter(x->x.id()==id).findFirst()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!b.paid()) {
            LocalDate due=month.atDay(Math.min(b.dueDay(),month.lengthOfMonth()));
            long entry=expenses.save(user.getName(),null,new Entry(b.label(),b.category(),b.amount(),
                due.isAfter(LocalDate.now()) ? LocalDate.now() : due));
            db.sql("INSERT INTO payments VALUES (?,?,?)").params(id,month.atDay(1),entry).update();
        }
        return "redirect:/?view=Bills&month="+month;
    }
}
