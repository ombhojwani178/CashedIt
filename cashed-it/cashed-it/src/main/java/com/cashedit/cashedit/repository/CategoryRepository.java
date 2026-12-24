package com.cashedit.cashedit.repository;

import com.cashedit.cashedit.entity.Category;
import org.springframework.data.repository.Repository;
import java.util.List;
import java.util.Optional;

public interface CategoryRepository extends Repository<Category, Long> {
    long countByUserId(Long userId);
    Category save(Category category);
    void delete(Category category);
    List<Category> findByUserId(Long userId);
    Optional<Category> findByIdAndUserId(Long id, Long userId);
    boolean existsByNameAndUserId(String name, Long userId);
    boolean existsByNameAndUserIdAndIdNot(String name, Long userId, Long id);
}
