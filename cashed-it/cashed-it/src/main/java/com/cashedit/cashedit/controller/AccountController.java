package com.cashedit.cashedit.controller;

import com.cashedit.cashedit.dto.*;
import com.cashedit.cashedit.entity.Preferences;
import com.cashedit.cashedit.service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users/me")
public class AccountController {
    private final UserService users;

    public AccountController(UserService users) { this.users = users; }

    @PatchMapping
    public UserResponse update(@Valid @RequestBody ProfileRequest request) {
        return users.rename(request.fullName());
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody PasswordRequest request) {
        users.changePassword(request);
    }

    @GetMapping("/preferences")
    public Preferences preferences() { return users.current().getPreferences(); }

    @PutMapping("/preferences")
    public Preferences save(@Valid @RequestBody Preferences preferences) {
        return users.savePreferences(preferences);
    }

    @GetMapping("/statistics")
    public UserService.Statistics statistics() { return users.statistics(); }

    @GetMapping("/export")
    public FinancialExport export() { return users.export(); }
}
