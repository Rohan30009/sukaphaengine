/**
 * Sukapha's Parishram — Flashcard UI Module (V1)
 * Provides consistent "+ Flashcard" button, Creation Modal, and Personal Flashcard Centre.
 */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function createButtonHTML(questionId, label, outcome) {
    var txt = label || '+ Flashcard';
    var context = ['correct','incorrect','skipped'].includes(outcome) ? outcome : 'unknown';
    return '<button type="button" class="fc-trigger-btn" data-fc-qid="' + esc(questionId) + '" onclick="window.FlashcardUI && window.FlashcardUI.openForQuestion(\'' + esc(questionId) + '\',{outcome:\'' + context + '\'})">' + esc(txt) + '</button>';
  }

  function ensureModalRoot() {
    var root = document.getElementById('fc-modal-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'fc-modal-root';
      document.body.appendChild(root);
    }
    return root;
  }

  function closeModal() {
    var root = document.getElementById('fc-modal-root');
    if (root) root.innerHTML = '';
  }

  // The flashcard screens are the new app's, shown over this page so that a test or review here is not lost.
  function openFrame(address, label) {
    var root = ensureModalRoot();
    // Ensure it overlays an already-open Recall dialog.
    document.body.appendChild(root);
    var opener = document.activeElement;
    root.innerHTML = '<div class="fc-backdrop fc-frame-backdrop"><div class="fc-modal fc-frame" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' +
      '<button type="button" class="fc-frame-close" aria-label="Close flashcards">&times;</button>' +
      '<iframe title="' + esc(label) + '" src="app/#/flashcards' + esc(address) + '"></iframe></div></div>';
    var close = root.querySelector('.fc-frame-close');
    close.onclick = function () { closeModal(); if (opener && opener.focus) opener.focus(); };
    close.focus();
  }
  if (global.addEventListener) global.addEventListener('message', function (e) {
    if (e.origin === global.location.origin && e.data && e.data.type === 'parishram-flashcards-close') closeModal();
  });

  function openForQuestion(qid, attemptContext) {
    var outcome = attemptContext && attemptContext.outcome;
    openFrame('?add=' + encodeURIComponent(qid) + (outcome ? '&outcome=' + encodeURIComponent(outcome) : ''), 'Add flashcards');
  }
  function openForModule(mid) {
    if (global.FlashcardEngine.subjectForModule(mid)) openFrame('?addModule=' + encodeURIComponent(mid), 'Add flashcards');
  }
  function openCentre() { openFrame('', 'Flashcards'); }

  // Saved cards due today, in deck order. The dashboard's preview uses the same rule.
  function dueCards() {
    var store = global.FlashcardScheduler.loadStore();
    var today = global.FlashcardScheduler.todayISO();
    var dueList = Object.keys(store.cards).map(function (id) { return store.cards[id]; })
      .filter(function (c) { return !c.suspended && (!c.nextReviewDate || c.nextReviewDate <= today); });
    return dueList;
  }

  global.FlashcardUI = {
    createButtonHTML: createButtonHTML,
    openForQuestion: openForQuestion,
    openForModule: openForModule,
    openCentre: openCentre,
    dueCards: dueCards,
    closeModal: closeModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
