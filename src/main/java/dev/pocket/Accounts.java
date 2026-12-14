package dev.pocket;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;

@Controller
record Accounts(JdbcClient db, BCryptPasswordEncoder passwords) {
    @GetMapping("/login")
    String login() {
        return "login";
    }

    @PostMapping("/register")
    String register(@RequestParam String username, @RequestParam String password) {
        if (!username.matches("[a-z0-9_]{3,32}") || password.isBlank() || password.length() < 10
                || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72)
            return "redirect:/login?invalid";
        try {
            db.sql("INSERT INTO accounts VALUES (?,?)").params(username, passwords.encode(password)).update();
        } catch (DuplicateKeyException duplicate) {
            return "redirect:/login?invalid";
        }
        return "redirect:/login?created";
    }
}
