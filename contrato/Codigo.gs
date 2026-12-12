/**
 * Risomed — recebe a solicitação de contrato PJ do formulário e envia por e-mail
 * com o PDF anexado.
 *
 * Instalação: ver INSTALAR.md
 */

// ---------------------------------------------------------------- configuração
// Troque o valor abaixo por um segredo seu (qualquer texto longo). O mesmo texto
// precisa estar em app.js na constante TOKEN.
var TOKEN = "rmd-4ee871f0be6c6b5bc5d8";

var PARA = "comercial@risomed.com.br";
var CC   = "alexandre@armodonto.com,sac@risomed.com.br,patricia@risomed.com.br,anapaula@risomed.com.br";
var NOME_REMETENTE = "Risomed - Solicitação de contrato";
var RESPONDER_PARA = "comercial@risomed.com.br";

// ------------------------------------------------------------------- recepção
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return json({ ok: false, erro: "sem dados" });
    }

    var raw = String(e.postData.contents || "");
    // O formulário posta como texto simples para não esbarrar em CORS.
    if (raw.indexOf("data=") === 0) raw = raw.substring(5);
    if (raw.indexOf("{") !== 0) {
      var pos = raw.indexOf("{");
      if (pos > -1) raw = raw.substring(pos);
    }
    var dados = JSON.parse(raw);

    if (String(dados.token || "") !== TOKEN) {
      return json({ ok: false, erro: "token inválido" });
    }
    if (!dados.pdf) {
      return json({ ok: false, erro: "PDF ausente" });
    }

    var nomeEmpresa = String(dados.empresa || "Empresa").substring(0, 120);
    var assunto = "Solicitação de contrato PJ - " + nomeEmpresa;
    var corpo = String(dados.texto || "").substring(0, 20000);

    var opcoes = {
      attachments: [{
        fileName: String(dados.nomeArquivo || "Solicitacao-de-Contrato.pdf"),
        mimeType: "application/pdf",
        content: dados.pdf
      }],
      name: NOME_REMETENTE,
      replyTo: RESPONDER_PARA,
      htmlBody: corpo.replace(/\n/g, "<br>")
    };

    // Monta a cópia sem repetir endereço.
    var lista = String(CC || "").split(",").map(function(s){ return s.trim(); }).filter(Boolean);
    var emailCliente = String(dados.emailCliente || "").replace(/[,\s]/g, "").toLowerCase();
    if (emailCliente && /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(emailCliente)) {
      var jaTem = lista.some(function(s){ return s.toLowerCase() === emailCliente; });
      if (!jaTem) lista.push(emailCliente);
    }
    if (lista.length) opcoes.cc = lista.join(",");

    MailApp.sendEmail(PARA, assunto, corpo, opcoes);

    return json({ ok: true });
  } catch (err) {
    console.error(err);
    return json({ ok: false, erro: String(err) });
  }
}

function doGet() {
  return json({ ok: true, servico: "solicitacao-contrato-risomed" });
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Teste manual: escolha esta função no editor e clique em Executar.
// Chega um e-mail com assunto "Solicitação de contrato PJ - TESTE Risomed".
function testarEnvio() {
  var pdf = Utilities.base64Encode(
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"
  );
  var r = doPost({
    postData: {
      contents: "data=" + JSON.stringify({
        token: TOKEN,
        empresa: "TESTE Risomed",
        nomeArquivo: "teste.pdf",
        texto: "Teste de envio do formulário de solicitação de contrato.\n\nSe você recebeu, está funcionando.",
        pdf: pdf
      })
    }
  });
  Logger.log(r.getContent());
}
