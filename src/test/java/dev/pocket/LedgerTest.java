package dev.pocket;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestBuilders.formLogin;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.hamcrest.Matchers.*;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:ledger;MODE=MySQL")
@AutoConfigureMockMvc
class LedgerTest {
    @Autowired MockMvc mvc;

    @Test
    void lifecycle() throws Exception {
        mvc.perform(get("/")).andExpect(status().is3xxRedirection());
        mvc.perform(post("/register").with(csrf()).param("username","alice").param("password","test-password"))
            .andExpect(redirectedUrl("/login?created"));
        mvc.perform(formLogin().user("alice").password("test-password")).andExpect(authenticated());
        mvc.perform(get("/").with(user("alice"))).andExpect(content().string(containsString("₹0.00")))
            .andExpect(content().string(not(containsString("₹null"))));
        mvc.perform(post("/save").with(user("alice"))).andExpect(status().isForbidden());
        mvc.perform(post("/save").with(user("alice")).with(csrf()).param("description","Coffee")
            .param("amount","42.50").param("spent","2025-01-15").param("category","Food"))
            .andExpect(redirectedUrl("/?month=2025-01"));
        mvc.perform(get("/?month=2025-01").with(user("alice"))).andExpect(content().string(containsString("Coffee")));
        mvc.perform(get("/?month=2025-01&category=Bills").with(user("alice")))
            .andExpect(content().string(not(containsString("Coffee"))));
        mvc.perform(get("/?month=2025-01").with(user("bob"))).andExpect(content().string(not(containsString("Coffee"))));
        String first=db.sql("SELECT id FROM expenses WHERE owner_name='alice'").query(Long.class).single().toString();
        for (String name : new String[]{"bob","alice"}) {
            var expected = name.equals("bob") ? status().isNotFound() : status().is3xxRedirection();
            mvc.perform(post("/save").with(user(name)).with(csrf()).param("id",first).param("description","Tea")
                .param("amount","23").param("spent","2025-01-15").param("category","Food")).andExpect(expected);
            mvc.perform(post("/delete/"+first+"?month=2025-01").with(user(name)).with(csrf())).andExpect(expected);
        }
        mvc.perform(get("/?month=2025-01").with(user("alice"))).andExpect(model().attribute("rows",empty()));
    }

    @Autowired org.springframework.jdbc.core.simple.JdbcClient db;

    @Test
    void billsAndLimits() throws Exception {
        mvc.perform(post("/register").with(csrf()).param("username","sam").param("password","sample-account"))
            .andExpect(redirectedUrl("/login?created"));
        mvc.perform(post("/budget").with(user("sam")).with(csrf()).param("month","2025-02")
            .param("category","Bills").param("amount","500")).andExpect(status().is3xxRedirection());
        mvc.perform(post("/bill").with(user("sam")).with(csrf()).param("month","2025-02")
            .param("label","Mobile").param("category","Bills").param("amount","450").param("day","31"))
            .andExpect(status().is3xxRedirection());
        mvc.perform(post("/bill/1/pay?month=2025-02").with(user("other")).with(csrf())).andExpect(status().isNotFound());
        for(int i=0;i<2;i++)
            mvc.perform(post("/bill/1/pay?month=2025-02").with(user("sam")).with(csrf())).andExpect(status().is3xxRedirection());
        mvc.perform(get("/?month=2025-02").with(user("sam"))).andExpect(model().attribute("spending","450.00"))
            .andExpect(model().attribute("budgets",hasSize(1))).andExpect(model().attribute("rows",hasSize(1)));
        mvc.perform(get("/?month=2025-02").with(user("other"))).andExpect(model().attribute("bills",empty()))
            .andExpect(model().attribute("budgets",empty()));
    }
}
