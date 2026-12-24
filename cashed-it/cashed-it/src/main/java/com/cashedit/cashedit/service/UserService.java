package com.cashedit.cashedit.service;

import com.cashedit.cashedit.dto.*;
import com.cashedit.cashedit.entity.User;
import com.cashedit.cashedit.mapper.UserMapper;
import com.cashedit.cashedit.repository.UserRepository;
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

    public UserService(UserRepository users, PasswordEncoder encoder) {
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
        return UserMapper.toResponse(users.saveAndFlush(user));
    }

    public User current() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return users.findByEmail(email).filter(User::isEnabled)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in again."));
    }
}
