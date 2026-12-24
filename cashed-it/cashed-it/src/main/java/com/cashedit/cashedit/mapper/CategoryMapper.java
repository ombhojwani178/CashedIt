package com.cashedit.cashedit.mapper;

import com.cashedit.cashedit.dto.CategoryRequest;
import com.cashedit.cashedit.dto.CategoryResponse;
import com.cashedit.cashedit.entity.Category;
import com.cashedit.cashedit.entity.User;

public final class CategoryMapper {

    private CategoryMapper() {
    }

    public static CategoryResponse toResponse(
            Category category) {

        return new CategoryResponse(
                category.getId(),
                category.getName()
        );
    }

    public static Category toEntity(
            CategoryRequest request, User user) {

        return new Category(
                request.name().trim(), user
        );
    }

    public static void updateEntity(
            Category category,
            CategoryRequest request) {

        category.setName(request.name().trim());
    }
}