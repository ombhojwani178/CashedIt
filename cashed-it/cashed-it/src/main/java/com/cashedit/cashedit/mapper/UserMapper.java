package com.cashedit.cashedit.mapper;

import com.cashedit.cashedit.dto.UserResponse;
import com.cashedit.cashedit.entity.User;

public final class UserMapper {
    private UserMapper() {}

    public static UserResponse toResponse(User user) {
        return new UserResponse(user.getId(), user.getFullName(), user.getEmail(), user.getCreatedAt(), user.getPreferences());
    }
}
