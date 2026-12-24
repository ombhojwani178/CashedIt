package com.cashedit.cashedit.service;

import com.cashedit.cashedit.config.AccountPrincipal;
import jakarta.servlet.http.*;
import org.springframework.stereotype.Component;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class AccountSessions implements HttpSessionListener {
    private record Entry(String email, long version, HttpSession session) {}
    private final ConcurrentHashMap<String, Entry> active = new ConcurrentHashMap<>();

    public void track(HttpSession session, AccountPrincipal principal) {
        active.put(session.getId(), new Entry(principal.getUsername(), principal.sessionVersion(), session));
    }

    @Override
    public void sessionDestroyed(HttpSessionEvent event) {
        active.remove(event.getSession().getId());
    }

    public void revoke(String email, long version) {
        active.forEach((id, entry) -> {
            if (entry.email().equals(email) && entry.version() < version && active.remove(id, entry)) {
                try {
                    entry.session().invalidate();
                } catch (IllegalStateException ignored) {
                    // The session already expired or was signed out concurrently.
                }
            }
        });
    }
}
