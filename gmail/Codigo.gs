// Vigia de empregos: script que roda NA SUA conta do Google (Apps Script), de 10 em 10 minutos.
// 1. Manda os currículos das vagas que você arrastou para a direita (e que têm e-mail de contato).
// 2. Olha as respostas dessas conversas e os avisos do LinkedIn, e manda para o app.
//
// Como instalar (uma vez): script.google.com → Novo projeto → cole este arquivo →
// Configurações do projeto → Propriedades do script: APP_URL (endereço do app) e CHAVE (Ajustes → Empregos) →
// volte ao editor, escolha a função "instalar" e clique em Executar (o Google pede permissão do Gmail).

var DIAS_RESPOSTAS = 7

function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t) })
  ScriptApp.newTrigger('rodar').timeBased().everyMinutes(10).create()
  rodar()
}

function config_() {
  var p = PropertiesService.getScriptProperties()
  var url = p.getProperty('APP_URL')
  var chave = p.getProperty('CHAVE')
  if (!url || !chave) throw new Error('Preencha APP_URL e CHAVE em Configurações do projeto → Propriedades do script')
  return { url: url.replace(/\/$/, ''), chave: chave }
}

function chamar_(metodo, corpo) {
  var c = config_()
  var opcoes = { method: metodo, headers: { Authorization: 'Bearer ' + c.chave }, muteHttpExceptions: true }
  if (corpo) {
    opcoes.contentType = 'application/json'
    opcoes.payload = JSON.stringify(corpo)
  }
  var r = UrlFetchApp.fetch(c.url + '/api/gmail', opcoes)
  if (r.getResponseCode() >= 300) throw new Error('App respondeu ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200))
  return JSON.parse(r.getContentText())
}

function sem_(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function rotulo_() {
  return GmailApp.getUserLabelByName('Vigia/Candidaturas') || GmailApp.createLabel('Vigia/Candidaturas')
}

function mensagem_(m, candidaturaId) {
  return {
    candidaturaId: candidaturaId,
    msg: m.getId(),
    de: m.getFrom(),
    assunto: m.getSubject(),
    trecho: m.getPlainBody().slice(0, 1500),
    data: m.getDate().toISOString(),
  }
}

function rodar() {
  var dados = chamar_('get')
  var eu = sem_(Session.getActiveUser().getEmail())
  var desde = Date.now() - DIAS_RESPOSTAS * 86400000

  // 1. Envios
  var envios = []
  dados.enviar.forEach(function (e) {
    try {
      var pdf = Utilities.newBlob(e.curriculoHtml, 'text/html', 'curriculo.html').getAs('application/pdf').setName(e.nomeArquivo)
      var enviada = GmailApp.createDraft(e.para, e.assunto, e.corpo, { attachments: [pdf] }).send()
      var conversa = enviada.getThread()
      conversa.addLabel(rotulo_())
      envios.push({ id: e.id, thread: conversa.getId() })
    } catch (erro) {
      envios.push({ id: e.id, erro: String((erro && erro.message) || erro) })
    }
  })

  // 2. Respostas nas conversas das candidaturas
  var respostas = []
  var vistas = {}
  dados.acompanhar.forEach(function (a) {
    var conversa
    try { conversa = GmailApp.getThreadById(a.thread) } catch (e) { return }
    if (!conversa || conversa.getLastMessageDate().getTime() < desde) return
    conversa.getMessages().forEach(function (m) {
      if (m.getDate().getTime() < desde || sem_(m.getFrom()).indexOf(eu) >= 0) return
      vistas[m.getId()] = true
      respostas.push(mensagem_(m, a.id))
    })
  })

  // 3. Avisos do LinkedIn e e-mails de recrutadores fora da conversa: casa pelo nome da empresa
  var empresas = dados.empresas.filter(function (x) { return sem_(x.empresa).length >= 4 })
  if (empresas.length) {
    GmailApp.search('newer_than:' + DIAS_RESPOSTAS + 'd -from:me -in:sent -in:chats', 0, 100).forEach(function (conversa) {
      conversa.getMessages().forEach(function (m) {
        if (vistas[m.getId()] || m.getDate().getTime() < desde || sem_(m.getFrom()).indexOf(eu) >= 0) return
        var cabecalho = sem_(m.getFrom() + ' ' + m.getSubject())
        // Do LinkedIn só valem os avisos de candidatura (jobs-noreply); alertas de vagas citam empresas à toa
        var doLinkedin = cabecalho.indexOf('jobs-noreply@linkedin.com') >= 0
        if (!doLinkedin && cabecalho.indexOf('linkedin') >= 0) return
        var texto = doLinkedin ? sem_(m.getSubject() + ' ' + m.getPlainBody().slice(0, 3000)) : cabecalho
        var achou = empresas.filter(function (x) { return texto.indexOf(sem_(x.empresa)) >= 0 })[0]
        if (!achou) return
        vistas[m.getId()] = true
        respostas.push(mensagem_(m, achou.id))
      })
    })
  }

  if (envios.length || respostas.length) chamar_('post', { envios: envios, respostas: respostas })
}
