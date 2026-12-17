/* Service worker — Solicitação de Equipamento (PWA)
   Estratégia:
   - Navegação (HTML): rede primeiro, cache como reserva (atualizações chegam sozinhas).
   - Arquivos do próprio site (ícones, manifesto): cache primeiro.
   - Só trata GET do mesmo domínio: chamadas ao banco central (Supabase),
     links mailto:/wa.me e qualquer endereço externo passam direto, sem cache.
   Ao publicar uma versão nova do app, incremente a versão do cache abaixo. */
"use strict";

var CACHE = "ficha-equipamento-v11";
var PRECACHE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(PRECACHE); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          return key === CACHE ? null : caches.delete(key);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;

  // Só GET do mesmo domínio entra no cache. O restante (POST do banco
  // central, mailto:, wa.me, domínios externos) segue direto para a rede.
  if (request.method !== "GET") return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // Rede primeiro: a versão nova do sistema aparece assim que publicada.
    // Sem internet, abre a cópia guardada (o hash #s= nunca chega aqui,
    // então links compartilhados continuam funcionando normalmente).
    event.respondWith(
      fetch(request)
        .then(function (response) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put("./index.html", copy);
          });
          return response;
        })
        .catch(function () {
          return caches.match("./index.html", { ignoreSearch: true });
        })
    );
    return;
  }

  // Demais arquivos do site: cache primeiro, rede como reserva.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(request, copy);
          });
        }
        return response;
      });
    })
  );
});
