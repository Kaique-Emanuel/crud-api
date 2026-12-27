package com.kaique.crudapi.Interface;

import com.kaique.crudapi.Model.Produto;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

// repositorio de produto
public interface ProdutoRepository extends JpaRepository <Produto, Long> {
    List<Produto> findByAtivoTrue();
    List<Produto> findByAtivoFalse();

    // busca travando a linha até a venda terminar
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Produto p where p.id = :id")
    Optional<Produto> buscarParaVender(@Param("id") Long id);
}
