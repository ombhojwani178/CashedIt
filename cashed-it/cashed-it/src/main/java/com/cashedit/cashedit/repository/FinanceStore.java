package com.cashedit.cashedit.repository;

import java.util.*;
import org.springframework.jdbc.core.*;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Repository
public class FinanceStore {
    private final JdbcTemplate jdbc;

    public FinanceStore(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public <T> List<T> rows(Class<T> type, String sql, Object... args) {
        return jdbc.query(sql, new DataClassRowMapper<>(type), args);
    }

    public <T> T one(Class<T> type, String sql, Object... args) {
        return rows(type, sql, args).stream().findFirst().orElseThrow(FinanceStore::missing);
    }

    public long count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    public void lock(long owner) {
        jdbc.queryForObject("select id from users where id=? for update", Long.class, owner);
    }

    public int change(String sql, Object... args) { return jdbc.update(sql, args); }

    public long insert(String sql, Object... args) {
        var keys = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            var statement = connection.prepareStatement(sql, new String[]{"id"});
            for (int i=0; i<args.length; i++) statement.setObject(i+1, args[i]);
            return statement;
        }, keys);
        return keys.getKey().longValue();
    }

    public static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Record unavailable.");
    }

    public static void require(boolean valid, String reason) {
        if (!valid) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, reason);
    }
}
