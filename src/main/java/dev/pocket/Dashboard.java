package dev.pocket;

import java.security.Principal;
import java.time.*;
import java.util.*;
import java.math.BigDecimal;
import jakarta.validation.Valid;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;

enum View { Overview, Transactions, Budgets, Bills, Reports }

@Controller
record Dashboard(Expenses expenses, Planning planning, JdbcClient db) {
    // The public walkthrough never reads customer tables or requires a shared password.
    @GetMapping("/demo")
    String demo(@RequestParam(required=false) YearMonth month,
                @RequestParam(defaultValue="Overview") View view, Model model) {
        var end=month==null ? YearMonth.now() : month;
        if(end.getYear()<1001 || end.getYear()>9998) return "redirect:/demo";
        List<Expense> history=new ArrayList<>();
        for (int i=0;i<6;i++) {
            var date=end.minusMonths(i).atDay(1);
            int offset=date.getMonthValue()%6;
            history.add(new Expense(i*10+1,"Groceries",Category.Food,BigDecimal.valueOf(4250+offset*500),date));
            history.add(new Expense(i*10+2,"Apartment rent",Category.Housing,BigDecimal.valueOf(21000),date));
            history.add(new Expense(i*10+3,"Metro pass",Category.Travel,BigDecimal.valueOf(1250+offset*120),date));
            history.add(new Expense(i*10+4,"Home supplies",Category.Shopping,BigDecimal.valueOf(3500+offset%2*7200),date));
            history.add(new Expense(i*10+5,"Salary",Category.Income,BigDecimal.valueOf(82500-offset*2300),date));
        }
        model.addAttribute("demo",true);
        model.addAttribute("history",history);
        model.addAttribute("month",end.toString());
        model.addAttribute("today",LocalDate.now().toString());
        model.addAttribute("view",view.name());
        model.addAttribute("categories",Category.values());
        model.addAttribute("linked",List.of());
        model.addAttribute("bills",List.of(new Bill(1,"Internet plan",Category.Bills,BigDecimal.valueOf(899),18,false)));
        model.addAttribute("budgets",List.of(new Budget(Category.Food,BigDecimal.valueOf(6000)),
            new Budget(Category.Travel,BigDecimal.valueOf(3000)),new Budget(Category.Shopping,BigDecimal.valueOf(8000)),
            new Budget(Category.Housing,BigDecimal.valueOf(21000))));
        return "home";
    }

    @GetMapping("/")
    String home(Principal user, @RequestParam(required=false) YearMonth month,
                @RequestParam(defaultValue="Overview") View view,
                @RequestParam(required=false) Category category, Model model) {
        var end = month == null ? YearMonth.now() : month;
        if (end.getYear()<1001 || end.getYear()>9998) return "redirect:/";
        var owner=user.getName();
        var history=expenses.history(owner,end.minusMonths(5).atDay(1),end.plusMonths(1).atDay(1),category);
        var rows=history.stream().filter(e->YearMonth.from(e.spent()).equals(end)).toList();
        var spending=rows.stream().filter(e->e.category()!=Category.Income).map(Expense::amount)
            .reduce(BigDecimal.ZERO,BigDecimal::add);
        model.addAttribute("demo",false);
        model.addAttribute("rows",rows);
        model.addAttribute("spending",spending.setScale(2).toPlainString());
        model.addAttribute("history",history);
        model.addAttribute("month",end.toString());
        model.addAttribute("today",LocalDate.now().toString());
        model.addAttribute("view",view.name());
        model.addAttribute("owner",owner);
        model.addAttribute("categories",Category.values());
        model.addAttribute("bills",planning.bills(owner,end));
        model.addAttribute("budgets",planning.budgets(owner,end));
        model.addAttribute("linked",db.sql("""
            SELECT p.expense_id FROM payments p JOIN expenses e ON p.expense_id=e.id
            WHERE e.owner_name=? AND p.period_start=?
            """).params(owner,end.atDay(1)).query(Long.class).list());
        return "home";
    }

    @PostMapping("/save")
    String save(Principal user, @RequestParam(required=false) Long id, @Valid Entry entry, BindingResult result) {
        if (result.hasErrors()) return "redirect:/?invalid";
        expenses.save(user.getName(), id, entry);
        return "redirect:/?month=" + YearMonth.from(entry.spent());
    }

    @PostMapping("/delete/{id}")
    String delete(Principal user, @PathVariable long id, @RequestParam YearMonth month) {
        expenses.delete(user.getName(), id);
        return "redirect:/?month=" + month;
    }
}
