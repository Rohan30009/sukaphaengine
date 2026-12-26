// Ordered feature initialization (classic scripts; shared lexical state).
try {
      if (typeof smRenderHub === "function") smRenderHub();
    } catch (e) { console.error("Study Material init error:", e); }

window.smOpenSubject = smOpenSubject;

window.smShowSubView = smShowSubView;

try {
      if (typeof initSharedNavigation === "function") initSharedNavigation();
      if (typeof updateDashboardPerfCards === "function") updateDashboardPerfCards();
      switchView("dashboard");
      // The new app links to one screen here, for example index.html#view=mock.
      const wanted = new URLSearchParams((location.hash || "").slice(1)).get("view");
      if (["prelims", "question-analytics", "daily-quiz", "mock", "pyqs", "apsc-mains", "upsc-mains", "themes", "performance", "revision-bank", "flashcards", "study-material"].includes(wanted)) switchView(wanted);
    } catch (e) { console.error("Initial dashboard render error:", e); }
