---
SECTION_ID: docs.respect.app_board
TYPE: board
---
# С УВАЖЕНИЕМ.
SUMMARY: Универсальный вежливый переводчик, Я.БЛАН и обратный перевод в одном приложении.
TEST_RUN: all — 10 tests, 0.065s, 10/10 green (2026-11-30)
NODES: |
  translator:
    title: Переводчик
    text: Вежливый перевод для семи адресатов, Я.БЛАН и обратный перевод. Прежние рабочие настройки сохранены.
    notes: [docs.respect.app_req]
    plans: [plans.implementation, plans.translator_merge, plans.universal_translator]
LAYOUT: |
  translator: {x: 0, y: 0}
