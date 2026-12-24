package com.cashedit.cashedit.service;

import com.cashedit.cashedit.dto.*;
import com.cashedit.cashedit.entity.User;
import com.cashedit.cashedit.mapper.UserMapper;
import com.cashedit.cashedit.repository.*;
import com.cashedit.cashedit.mapper.CategoryMapper;
import com.cashedit.cashedit.mapper.ExpenseMapper;
import com.cashedit.cashedit.entity.Preferences;
import com.cashedit.cashedit.config.AccountPrincipal;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Service
public class UserService {
    private final UserRepository users;
    private final PasswordEncoder encoder;

    private final FinanceStore db;
    private final CategoryRepository categories;
    private final ExpenseRepository expenses;
    private final AccountSessions sessions;

    public UserService(UserRepository users, PasswordEncoder encoder, CategoryRepository categories,
                       ExpenseRepository expenses, AccountSessions sessions, FinanceStore db) {
        this.categories = categories;
        this.expenses = expenses;
        this.sessions = sessions;
        this.db = db;
        this.users = users;
        this.encoder = encoder;
    }

    public static String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    public static void checkPassword(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72 || password.indexOf(0) >= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Use at most 72 UTF-8 bytes and no null characters.");
        }
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        checkPassword(request.password());
        String email = normalize(request.email());
        if (users.findByEmail(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered.");
        }
        User user = new User(request.fullName().strip(), email, encoder.encode(request.password()));
        users.saveAndFlush(user);
        for (String name : java.util.List.of("Food & Drinks","Transit","Housing","Other"))
            categories.save(new com.cashedit.cashedit.entity.Category(name,user));
        for (String name : java.util.List.of("Salary","Internship Stipend","Freelancing","Pocket Money",
                "Scholarship","Business","Interest","Dividends","Gifts","Other")) {
            var category = new com.cashedit.cashedit.entity.Category(name,user);
            category.setKind("INCOME");
            categories.save(category);
        }
        return UserMapper.toResponse(user);
    }

    public User current() {
        var principal = (AccountPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return users.findByEmail(principal.getUsername()).filter(User::isEnabled)
                .filter(user -> user.getSessionVersion() == principal.sessionVersion())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in again."));
    }

    @Transactional
    public UserResponse rename(String name) {
        User user = current();
        user.rename(name.strip());
        return UserMapper.toResponse(user);
    }

    @Transactional
    public Preferences savePreferences(Preferences preferences) {
        current().setPreferences(preferences);
        return preferences;
    }

    @Transactional
    public void changePassword(PasswordRequest body) {
        var user = current();
        checkPassword(body.currentPassword());
        checkPassword(body.newPassword());
        if (!encoder.matches(body.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect.");
        }
        if (!body.newPassword().equals(body.confirmPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New passwords do not match.");
        }
        if (encoder.matches(body.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a different password.");
        }
        user.replacePassword(encoder.encode(body.newPassword()));
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                sessions.revoke(user.getEmail(), user.getSessionVersion());
                SecurityContextHolder.clearContext();
            }
        });
    }

    public record Statistics(long transactions, long categories) {}

    @Transactional(readOnly = true)
    public Statistics statistics() {
        var id = current().getId();
        return new Statistics(db.count("select count(*) from expenses where user_id=?",id), categories.countByUserId(id));
    }

    @Transactional(readOnly = true)
    public FinancialExport export() {
        var id = current().getId();
        return new FinancialExport("INR",
                categories.findByUserId(id).stream().map(CategoryMapper::toResponse).toList(),
                expenses.findByUserIdOrderByExpenseDateDescIdDesc(id).stream()
                        .map(ExpenseMapper::toResponse).toList());
    }
}
