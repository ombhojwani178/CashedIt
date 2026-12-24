package com.cashedit.cashedit.config;

import com.cashedit.cashedit.entity.User;
import org.springframework.security.core.authority.AuthorityUtils;

// Spring erases the inherited password after authentication. Keep only the version for revocation.
public final class AccountPrincipal extends org.springframework.security.core.userdetails.User {
    private final long sessionVersion;

    public AccountPrincipal(User user) {
        super(user.getEmail(), user.getPasswordHash(), user.isEnabled(), true, true, true,
                AuthorityUtils.createAuthorityList("ROLE_USER"));
        this.sessionVersion = user.getSessionVersion();
    }

    public long sessionVersion() { return sessionVersion; }
}
