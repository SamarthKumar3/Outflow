package dev.pocket;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

enum Category { Food, Housing, Travel, Shopping, Health, Bills, Other, Income }

record Entry(@NotBlank @Size(max=100) String description, @NotNull Category category,
             @NotNull @Positive @Digits(integer=10, fraction=2) BigDecimal amount,
             @NotNull @PastOrPresent LocalDate spent) {}

record Expense(long id, String description, Category category, BigDecimal amount, LocalDate spent) {}

@Component
record Expenses(JdbcClient db) {
    List<Expense> history(String owner, LocalDate from, LocalDate until, Category category) {
        var query = db.sql("""
            SELECT id, description, category, amount, spent FROM expenses
            WHERE owner_name=? AND spent>=? AND spent<?
            """ + (category == null ? "" : " AND category=?") + " ORDER BY spent DESC, id DESC")
            .params(owner, from, until);
        if (category != null) query.param(category.name());
        return query.query(Expense.class).list();
    }

    long save(String owner, Long id, Entry e) {
        if (e.spent().getYear() < 1001) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if (id == null) {
            var key = new org.springframework.jdbc.support.GeneratedKeyHolder();
            db.sql("INSERT INTO expenses(description,category,amount,spent,owner_name) VALUES (?,?,?,?,?)")
                .params(e.description().strip(), e.category().name(), e.amount(), e.spent(), owner).update(key);
            return key.getKey().longValue();
        } else {
            check(db.sql("UPDATE expenses SET description=?, category=?, amount=?, spent=? WHERE owner_name=? AND id=? AND id NOT IN (SELECT expense_id FROM payments)")
                .params(e.description().strip(), e.category().name(), e.amount(), e.spent(), owner, id).update());
            return id;
        }
    }

    void delete(String owner, long id) {
        check(db.sql("DELETE FROM expenses WHERE owner_name=? AND id=?").params(owner, id).update());
    }

    private void check(int count) {
        if (count != 1) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
