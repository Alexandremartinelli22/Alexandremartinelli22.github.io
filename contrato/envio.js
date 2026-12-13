/* Risomed - envio automatico da solicitacao de contrato.
   Carregado depois de app.js: envia o PDF por e-mail sem o cliente precisar anexar. */
(function () {
  "use strict";

  var ENDPOINT = "https://script.google.com/macros/s/AKfycbzX5tLbU9zCAxywniorh5JNobdNqGohzIMrgvbrW1tVegRtfEDTuv-zmPxuChOpeA58HQ/exec";
  var TOKEN = "rmd-4ee871f0be6c6b5bc5d8";

  function $(id) { return document.getElementById(id); }

  function txt(el) {
    if (!el) return "";
    return (el.innerText || el.textContent || "").replace(/\u00a0/g, " ").trim();
  }

  function empresaNome() {
    var r = $("fRazao");
    if (r && r.textContent.trim()) return r.textContent.trim();
    var b = $("revEmpresa") ? $("revEmpresa").querySelector("b") : null;
    return b ? b.textContent.trim() : "Empresa";
  }

  function resumo() {
    return [
      "Solicitação de contrato PJ — Risomed",
      "",
      "EMPRESA",
      txt($("revEmpresa")),
      "",
      "PESSOAS",
      txt($("revPessoas")),
      "",
      "CONTRATO",
      txt($("revContrato")),
      "",
      "Documento em anexo."
    ].join("\n");
  }

  function b64(bytes) {
    var out = "", CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(out);
  }

  function nomeArquivo() {
    var n = empresaNome().replace(/[^\w]+/g, "-");
    return "Solicitacao-de-Contrato-" + n + ".pdf";
  }

  function mostrar(titulo, lead, nota, manual) {
    if ($("saidaTitulo")) $("saidaTitulo").textContent = titulo;
    if ($("saidaLead")) $("saidaLead").textContent = lead;
    if ($("doneNote")) $("doneNote").textContent = nota;
    if ($("btnMail")) {
      if (manual) $("btnMail").classList.remove("hidden");
      else $("btnMail").classList.add("hidden");
    }
  }

  var ocupado = false;

  function enviar() {
    var bytes = window.__pdfBytes;
    if (!bytes || ocupado) return;
    ocupado = true;

    var emailCliente = $("rMail") ? $("rMail").value.trim() : "";

    mostrar("Enviando…", "Um instante: estou mandando a solicitação para a Risomed.", "", false);

    var payload = {
      token: TOKEN,
      empresa: empresaNome(),
      nomeArquivo: nomeArquivo(),
      texto: resumo(),
      emailCliente: emailCliente,
      pdf: b64(bytes)
    };

    fetch(ENDPOINT, {
      method: "POST",
      mode: "cors",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: "data=" + JSON.stringify(payload)
    })
      .then(function (r) { return r.text(); })
      .then(function (t) {
        var ok = false;
        try { ok = !!JSON.parse(t).ok; } catch (e) { ok = false; }
        if (ok) {
          mostrar("Solicitação enviada",
            "Já mandei para a Risomed com o PDF anexado. Você não precisa fazer nada.",
            "O responsável comercial recebe e responde no mesmo e-mail.", false);
        } else {
          mostrar("Solicitação pronta",
            "Não consegui enviar automaticamente. O documento foi baixado: abra o e-mail já preenchido e anexe o arquivo.",
            "Se o download não abrir, toque em “Baixar de novo”.", true);
        }
      })
      .catch(function () {
        mostrar("Solicitação pronta",
          "Não consegui enviar automaticamente. O documento foi baixado: abra o e-mail já preenchido e anexe o arquivo.",
          "Se o download não abrir, toque em “Baixar de novo”.", true);
      });
  }

  document.addEventListener("click", function (e) {
    var alvo = e.target;
    if (!alvo || !alvo.closest) return;
    if (!alvo.closest("#btnSend")) return;
    setTimeout(enviar, 500);
  });
})();
