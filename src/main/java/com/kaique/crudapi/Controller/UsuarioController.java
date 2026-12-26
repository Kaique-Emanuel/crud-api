package com.kaique.crudapi.Controller;

import com.kaique.crudapi.Model.Usuario;
import com.kaique.crudapi.Service.UsuarioService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.beans.factory.annotation.Value;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;



@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/usuario")

// controller de usuario
public class UsuarioController {
    @Value("${app.chave-cadastro}")
    private String chaveCadastro;

    private final UsuarioService service;
    private final PasswordEncoder passwordEncoder;

    public UsuarioController(UsuarioService service, PasswordEncoder passwordEncoder) {
        this.service = service;
        this.passwordEncoder = passwordEncoder;
    }

    // retorna dados do usuario logado
    @GetMapping("/me")
    public Map<String, String> usuarioLogado(Authentication auth) {
        Usuario u = service.buscarPorLogin(auth.getName());
        Map<String, String> resposta = new java.util.HashMap<>();
        resposta.put("login", u.getLogin());
        resposta.put("email", u.getEmail() != null ? u.getEmail() : "");
        resposta.put("role", u.getRole() != null ? u.getRole() : "USER");
        resposta.put("fotoUrl", u.getFotoUrl() != null ? u.getFotoUrl() : "");
        return resposta;
    }

    @GetMapping
    public ResponseEntity<List<Usuario>> buscarTodos(Authentication auth) {
        if (!ehAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        return ResponseEntity.ok(service.listaTodos());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Usuario> buscarPorId(@PathVariable Long id, Authentication auth) {
        if (!ehAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        Usuario usuario = service.buscarUsuario(id);
        if (usuario == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(usuario);
    }

@PostMapping
public ResponseEntity<Map<String, String>> cadastrar(@RequestBody Map<String, String> body) {
    String login = body.getOrDefault("login", "").trim();
    String email = body.getOrDefault("email", "").trim();
    String senha = body.getOrDefault("senha", "");
    String chave = body.getOrDefault("chave", "");

    // chave vazia no servidor = ninguém se cadastra
    if (chaveCadastro.isBlank() || !chaveCadastro.equals(chave)) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("mensagem", "Chave de acesso inválida."));
    }
    if (login.isBlank() || senha.length() < 6) {
        return ResponseEntity.badRequest()
                .body(Map.of("mensagem", "Informe o usuário e uma senha com 6 caracteres ou mais."));
    }
    if (service.buscarPorLogin(login) != null) {
        return ResponseEntity.badRequest()
                .body(Map.of("mensagem", "Esse usuário já está em uso."));
    }

    // o servidor monta o usuário: quem se cadastra é sempre USER
    Usuario usuario = new Usuario();
    usuario.setLogin(login);
    usuario.setEmail(email);
    usuario.setSenha(passwordEncoder.encode(senha));
    usuario.setRole("USER");
    service.salvar(usuario);

    return ResponseEntity.ok(Map.of("mensagem", "Conta criada."));
}

@GetMapping("/chave-cadastro")
public ResponseEntity<Map<String, String>> verChave(Authentication auth) {
    if (!ehAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
    return ResponseEntity.ok(Map.of("chave", chaveCadastro));
}

    @PostMapping("/foto")
    public ResponseEntity<Map<String, String>> atualizarMinhaFoto(@RequestBody Map<String, String> body, Authentication auth) {
        if (auth == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();

        String fotoUrl = body.get("fotoUrl");
        Usuario usuario = service.buscarPorLogin(auth.getName());
        if (usuario == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();

        usuario.setFotoUrl(fotoUrl);
        service.salvar(usuario);

        return ResponseEntity.ok(Map.of("mensagem", "Foto atualizada com sucesso."));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deletar(@PathVariable Long id, Authentication auth) {
        if (!ehAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        service.excluirUsuario(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}")
    public ResponseEntity<Usuario> atualizar(@PathVariable Long id, @RequestBody Usuario usuarioAtualizado, Authentication auth) {
        if (!ehAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        Usuario existente = service.buscarUsuario(id);
        if (existente == null) return ResponseEntity.notFound().build();

        existente.setLogin(usuarioAtualizado.getLogin());
        existente.setEmail(usuarioAtualizado.getEmail());

        // Só atualiza a senha se uma nova foi enviada
        if (usuarioAtualizado.getSenha() != null && !usuarioAtualizado.getSenha().isBlank()) {
            existente.setSenha(passwordEncoder.encode(usuarioAtualizado.getSenha()));
        }

        // Só atualiza o role se foi enviado
        if (usuarioAtualizado.getRole() != null && !usuarioAtualizado.getRole().isBlank()) {
            existente.setRole(usuarioAtualizado.getRole());
        }

        return ResponseEntity.ok(service.salvar(existente));
    }

    @PostMapping("/{id}/gerar-senha")
    public ResponseEntity<Map<String, String>> gerarSenhaTemporaria(@PathVariable Long id, Authentication auth) {
        if (!ehAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        Usuario usuario = service.buscarUsuario(id);
        if (usuario == null) return ResponseEntity.notFound().build();

        String senhaTemporaria = "Temp@" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        usuario.setSenha(passwordEncoder.encode(senhaTemporaria));
        usuario.setResetSolicitado(false);
        usuario.setResetSolicitadoEm(null);
        service.salvar(usuario);

        return ResponseEntity.ok(Map.of(
                "senhaTemporaria", senhaTemporaria,
                "mensagem", "Senha temporaria gerada com sucesso."
        ));
    }

    @PostMapping("/esqueci-senha")
    // marca solicitacao de reset para o admin ver
    public ResponseEntity<Map<String, String>> esqueciSenha(@RequestBody Map<String, String> body) {
        String login = body.getOrDefault("login", "").trim();
        String email = body.getOrDefault("email", "").trim();

        if (!login.isBlank() && !email.isBlank()) {
            Usuario usuario = service.buscarPorLogin(login);
            if (usuario != null && usuario.getEmail() != null && usuario.getEmail().equalsIgnoreCase(email)) {
                usuario.setResetSolicitado(true);
                usuario.setResetSolicitadoEm(LocalDateTime.now());
                service.salvar(usuario);
            }
        }

        return ResponseEntity.ok(Map.of(
                "mensagem", "Se os dados estiverem corretos, um administrador verá sua solicitação e poderá gerar uma senha temporária."
        ));
    }

    @PostMapping("/alterar-senha")
    public ResponseEntity<Map<String, String>> alterarMinhaSenha(@RequestBody Map<String, String> body, Authentication auth) {
        if (auth == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();

        String senhaAtual = body.getOrDefault("senhaAtual", "");
        String novaSenha = body.getOrDefault("novaSenha", "");

        if (novaSenha.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("mensagem", "A nova senha deve ter pelo menos 6 caracteres."));
        }

        Usuario usuario = service.buscarPorLogin(auth.getName());
        if (usuario == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();

        if (!passwordEncoder.matches(senhaAtual, usuario.getSenha())) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("mensagem", "Senha atual incorreta."));
        }

        usuario.setSenha(passwordEncoder.encode(novaSenha));
        usuario.setResetSolicitado(false);
        usuario.setResetSolicitadoEm(null);
        service.salvar(usuario);

        return ResponseEntity.ok(Map.of("mensagem", "Senha alterada com sucesso."));
    }

    private boolean ehAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
