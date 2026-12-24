package com.cashedit.cashedit.service;

import com.cashedit.cashedit.dto.CategoryRequest;
import com.cashedit.cashedit.dto.CategoryResponse;
import com.cashedit.cashedit.entity.Category;
import com.cashedit.cashedit.mapper.CategoryMapper;
import com.cashedit.cashedit.repository.CategoryRepository;
import com.cashedit.cashedit.repository.ExpenseRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class CategoryService {
    private final CategoryRepository categoryRepository;
    private final UserService users;
    private final ExpenseRepository expenseRepository;

    public CategoryService(UserService users, CategoryRepository categoryRepository, ExpenseRepository expenseRepository) {
        this.users = users;
        this.categoryRepository = categoryRepository;
        this.expenseRepository = expenseRepository;
    }

    @Transactional
    public CategoryResponse createCategory(
            CategoryRequest request) {

        String name = request.name().trim();

        var owner = users.current();
        if (categoryRepository.existsByNameAndKindAndUserId(name, java.util.Objects.requireNonNullElse(request.kind(), "EXPENSE"), owner.getId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Category already exists");
        }

        Category category =
                CategoryMapper.toEntity(request, owner);

        Category savedCategory =
                categoryRepository.save(category);

        return CategoryMapper.toResponse(savedCategory);
    }

    public List<CategoryResponse> getAllCategories() {

        return categoryRepository.findByUserId(users.current().getId())
                .stream()
                .map(CategoryMapper::toResponse)
                .toList();
    }

    public CategoryResponse getCategoryById(Long id) {

        Category category = findCategory(id);

        return CategoryMapper.toResponse(category);
    }

    @Transactional
    public CategoryResponse updateCategory(
            Long id,
            CategoryRequest request) {

        Category category = findCategory(id);

        String name = request.name().trim();

        if (categoryRepository.existsByNameAndKindAndUserIdAndIdNot(name, category.getKind(), category.getUser().getId(), id)) {

            throw new ResponseStatusException(HttpStatus.CONFLICT, "Category already exists");
        }

        CategoryMapper.updateEntity(category, request);

        return CategoryMapper.toResponse(category);
    }

    @Transactional
    public void deleteByCategoryId(Long id) {

        Category category = findCategory(id);

        if (expenseRepository.existsByCategory_IdAndUserId(id, category.getUser().getId())) {

            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Cannot delete a category containing expenses"
            );
        }

        categoryRepository.delete(category);
    }

    private Category findCategory(Long id) {

        return categoryRepository.findByIdAndUserId(id, users.current().getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Category not found with ID: " + id));
    }
}
