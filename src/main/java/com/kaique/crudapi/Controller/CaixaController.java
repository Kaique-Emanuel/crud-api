package com.kaique.crudapi.Controller;

import com.kaique.crudapi.Service.CaixaService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

// recebe o carrinho da tela de caixa
@RestController
@RequestMapping("/caixa")
public class CaixaController {

    private final CaixaService service;

    public CaixaController(CaixaService service) {
        this.service = service;
    }

    @PostMapping("/finalizar")
    public Map<String, Object> finalizar(@RequestBody CaixaService.Pedido pedido, Authentication auth) {
        return service.finalizar(pedido, auth.getName());
    }

    // erro de regra da venda vira resposta 400 com a mensagem
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> erroDeVenda(IllegalArgumentException erro) {
        return ResponseEntity.badRequest().body(Map.of("mensagem", erro.getMessage()));
    }
}
