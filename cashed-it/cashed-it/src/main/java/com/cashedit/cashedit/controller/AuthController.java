package com.cashedit.cashedit.controller;

import com.cashedit.cashedit.dto.*;
import com.cashedit.cashedit.config.AccountPrincipal;
import com.cashedit.cashedit.service.AccountSessions;
import com.cashedit.cashedit.mapper.UserMapper;
import com.cashedit.cashedit.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserService users;
    private final AuthenticationManager manager;
    private final HttpSessionSecurityContextRepository contexts;

    private final AccountSessions sessions;

    public AuthController(AccountSessions sessions, UserService users, AuthenticationManager manager,
                          HttpSessionSecurityContextRepository contexts) {
        this.sessions = sessions;
        this.users = users;
        this.manager = manager;
        this.contexts = contexts;
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse register(@Valid @RequestBody RegisterRequest body) {
        return users.register(body);
    }

    @PostMapping("/login")
    public UserResponse login(@Valid @RequestBody LoginRequest body,
                              HttpServletRequest request, HttpServletResponse response) {
        UserService.checkPassword(body.password());
        try {
            var authentication = manager.authenticate(UsernamePasswordAuthenticationToken
                    .unauthenticated(UserService.normalize(body.email()), body.password()));
            // Discard the anonymous session and its CSRF token on privilege change.
            var previous = request.getSession(false);
            if (previous != null) previous.invalidate();
            var context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(authentication);
            SecurityContextHolder.setContext(context);
            contexts.saveContext(context, request, response);
            sessions.track(request.getSession(), (AccountPrincipal) authentication.getPrincipal());
            return me();
        } catch (AuthenticationException ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }
    }

    @GetMapping("/me")
    public UserResponse me() {
        return UserMapper.toResponse(users.current());
    }
}
