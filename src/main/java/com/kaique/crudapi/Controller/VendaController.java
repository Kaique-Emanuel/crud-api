package com.kaique.crudapi.Controller;

import com.kaique.crudapi.Interface.ProdutoRepository;
import com.kaique.crudapi.Interface.VendaRepository;
import com.kaique.crudapi.Model.Produto;
import com.kaique.crudapi.Model.Venda;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;

import java.time.LocalDate;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

import com.kaique.crudapi.Interface.UsuarioRepository;
import com.kaique.crudapi.Model.Usuario;
import java.util.ArrayList;
import java.util.Comparator;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/venda")
public class VendaController {

    private final VendaRepository repository;
    private final ProdutoRepository produtoRepository;
    private final UsuarioRepository usuarioRepository;

public VendaController(VendaRepository repository, ProdutoRepository produtoRepository,
                       UsuarioRepository usuarioRepository) {
    this.repository = repository;
    this.produtoRepository = produtoRepository;
    this.usuarioRepository = usuarioRepository;
}
    

@GetMapping
public List<Venda> listarVendas(Authentication auth) {
    return vendasVisiveis(auth);
}

@GetMapping("/recentes")
public List<Venda> listarRecentes(Authentication auth) {
    return vendasVisiveis(auth).stream()
            .filter(venda -> venda.getDataHora() != null)
            .sorted(Comparator.comparing(Venda::getDataHora).reversed())
            .limit(10)
            .toList();
}

    @GetMapping("/ranking")
public Map<String, Object> ranking(@RequestParam(required = false) Integer ano,
                                   @RequestParam(required = false) Integer mes,
                                   Authentication auth) {
    // só vendas que têm vendedor e data
    List<Venda> todas = repository.findAll().stream()
            .filter(v -> v.getVendedor() != null && v.getDataHora() != null)
            .toList();

    // aplica os filtros (null = sem filtro)
    List<Venda> filtradas = todas.stream()
            .filter(v -> ano == null || v.getDataHora().getYear() == ano)
            .filter(v -> mes == null || v.getDataHora().getMonthValue() == mes)
            .toList();

    // separa as vendas por vendedor
    Map<String, List<Venda>> porVendedor = filtradas.stream()
            .collect(Collectors.groupingBy(Venda::getVendedor));

    // soma os números de cada vendedor
    List<Map<String, Object>> lista = new ArrayList<>();
    porVendedor.forEach((login, vendas) -> {
        Usuario usuario = usuarioRepository.findByLogin(login);

        Map<String, Object> linha = new LinkedHashMap<>();
        linha.put("vendedor", login);
        linha.put("fotoUrl", usuario != null ? usuario.getFotoUrl() : null);
        linha.put("faturamento", somarFaturamento(vendas));
        linha.put("itens", somarItens(vendas));
        linha.put("vendas", contarVendas(vendas));
        lista.add(linha);
    });

    // maior faturamento primeiro
    Comparator<Map<String, Object>> porFaturamento =
            Comparator.comparingDouble(linha -> (Double) linha.get("faturamento"));
    lista.sort(porFaturamento.reversed());

        // guarda a posição antes de esconder os outros
        for (int i = 0; i < lista.size(); i++) {
        lista.get(i).put("posicao", i + 1);
        }

        // vendedor só recebe a própria linha e os próprios totais
        List<Venda> visiveis = filtradas;
        if (!ehAdmin(auth)) {
        // mantém o top 3 e a própria linha
        lista.removeIf(linha -> (Integer) linha.get("posicao") > 3
                && !linha.get("vendedor").equals(auth.getName()));

        // apaga os números dos colegas antes de enviar
        lista.stream()
                .filter(linha -> !linha.get("vendedor").equals(auth.getName()))
                .forEach(linha -> {
                        linha.remove("faturamento");
                        linha.remove("itens");
                        linha.remove("vendas");
                });

        visiveis = filtradas.stream()
                .filter(venda -> venda.getVendedor().equals(auth.getName()))
                .toList();
        }

    // anos que existem no banco, para montar o filtro
    List<Integer> anos = todas.stream()
            .map(v -> v.getDataHora().getYear())
            .distinct()
            .sorted()
            .toList();

    Map<String, Object> dados = new LinkedHashMap<>();
    dados.put("ranking", lista);
    dados.put("faturamentoTotal", somarFaturamento(visiveis));
    dados.put("itensTotal", somarItens(visiveis));
    dados.put("vendasTotal", contarVendas(visiveis));
    dados.put("anos", anos);
    return dados;
}

private List<Venda> umaPorCompra(List<Venda> vendas) {
    Map<String, Venda> compras = new LinkedHashMap<>();
    // vendas antigas não têm código, então cada uma conta sozinha
    vendas.forEach(v -> compras.putIfAbsent(
            v.getCodigoVenda() != null ? v.getCodigoVenda() : "id-" + v.getId(), v));
    return new ArrayList<>(compras.values());
}

private int contarVendas(List<Venda> vendas) {
    return umaPorCompra(vendas).size();
}

private boolean ehAdmin(Authentication auth) {
    return auth.getAuthorities().stream()
            .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
}

// admin vê tudo; vendedor vê só o que é dele
private List<Venda> vendasVisiveis(Authentication auth) {
    List<Venda> todas = repository.findAll();
    if (ehAdmin(auth)) return todas;
    return todas.stream()
            .filter(venda -> auth.getName().equals(venda.getVendedor()))
            .toList();
}

private double somarFaturamento(List<Venda> vendas) {
    return vendas.stream()
            .mapToDouble(v -> v.getValorTotal() != null ? v.getValorTotal() : 0.0)
            .sum();
}

private int somarItens(List<Venda> vendas) {
    return vendas.stream()
            .mapToInt(v -> v.getQuantidade() != null ? v.getQuantidade() : 0)
            .sum();
}

    @GetMapping("/relatorio")
        public Map<String, Object> relatorio(Authentication auth) {
        List<Venda> vendas = vendasVisiveis(auth);
        List<Produto> produtos = produtoRepository.findByAtivoTrue();
        LocalDate hoje = LocalDate.now();

        int vendasHoje = vendas.stream()
                .filter(v -> v.getDataHora() != null && v.getDataHora().toLocalDate().isEqual(hoje))
                .mapToInt(v -> v.getQuantidade() != null ? v.getQuantidade() : 0)
                .sum();

        double faturamentoHoje = vendas.stream()
                .filter(v -> v.getDataHora() != null && v.getDataHora().toLocalDate().isEqual(hoje))
                .mapToDouble(v -> v.getValorTotal() != null ? v.getValorTotal() : 0.0)
                .sum();

        double faturamentoTotal = vendas.stream()
                .mapToDouble(v -> v.getValorTotal() != null ? v.getValorTotal() : 0.0)
                .sum();

        String produtoMaisVendido = vendas.stream()
                .collect(Collectors.groupingBy(
                        v -> v.getProdutoNome() != null ? v.getProdutoNome() : "Produto sem nome",
                        Collectors.summingInt(v -> v.getQuantidade() != null ? v.getQuantidade() : 0)
                ))
                .entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(e -> e.getKey() + " (" + e.getValue() + ")")
                .orElse("Sem vendas");

        // uma linha por compra, para não contar cada item como uma venda
        List<Venda> compras = umaPorCompra(vendas);

        String pagamentoMaisUsado = compras.stream()
                .collect(Collectors.groupingBy(
                        x -> x.getFormaPagamento() != null ? x.getFormaPagamento() : "Não informado",
                        Collectors.counting()))
                .entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(e -> e.getKey() != null ? e.getKey() : "Não informado")
                .orElse("Sem vendas");

        Map<String, Long> pagamentos = compras.stream()
                .collect(Collectors.groupingBy(
                        v -> v.getFormaPagamento() != null ? v.getFormaPagamento() : "Não informado",
                        LinkedHashMap::new,
                        Collectors.counting()
                ));

        long estoqueBaixo = produtos.stream()
                .filter(p -> p.getQuantidade() != null && p.getQuantidade() < 5)
                .count();

        Map<String, Object> dados = new LinkedHashMap<>();
        dados.put("vendasHoje", vendasHoje);
        dados.put("faturamentoHoje", faturamentoHoje);
        dados.put("faturamentoTotal", faturamentoTotal);
        dados.put("produtoMaisVendido", produtoMaisVendido);
        dados.put("pagamentoMaisUsado", pagamentoMaisUsado);
        dados.put("pagamentos", pagamentos);
        dados.put("estoqueBaixo", estoqueBaixo);
        dados.put("totalVendasRegistradas", contarVendas(vendas));
        return dados;
    }
}
