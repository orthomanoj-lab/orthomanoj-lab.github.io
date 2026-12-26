(() => {
  const root = document.documentElement;
  root.classList.add("js");

  /* ---------- New-tab hints for screen readers ---------- */
  document.querySelectorAll('a[target="_blank"]').forEach((link) => {
    if (link.querySelector(".new-tab-hint")) return;
    const hint = document.createElement("span");
    hint.className = "visually-hidden new-tab-hint";
    hint.textContent = " (opens in a new tab)";
    link.appendChild(hint);
  });

  /* ---------- Sticky header state ---------- */
  const header = document.querySelector(".site-header");
  const updateHeader = () => {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 12);
  };
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  /* ---------- Mobile navigation ---------- */
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.getElementById("site-nav");

  if (toggle && nav) {
    const setOpen = (open) => {
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
    };

    toggle.addEventListener("click", () => {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) setOpen(false);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setOpen(false);
        toggle.focus();
      }
    });

    document.addEventListener("click", (event) => {
      if (
        toggle.getAttribute("aria-expanded") === "true" &&
        !event.target.closest(".site-header")
      ) {
        setOpen(false);
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 880) setOpen(false);
    });
  }

  /* ---------- Copy email address ---------- */
  const copyButtons = document.querySelectorAll("[data-copy]");
  copyButtons.forEach((button) => {
    const original = button.textContent;
    let timer;

    button.addEventListener("click", async () => {
      const text = button.getAttribute("data-copy") || "";
      let copied = false;

      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (error) {
        const field = document.createElement("textarea");
        field.value = text;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        try {
          copied = document.execCommand("copy");
        } catch (copyError) {
          copied = false;
        }
        field.remove();
      }

      button.textContent = copied ? "Copied" : "Press Ctrl+C";
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.textContent = original;
      }, 1800);
    });
  });


  /* ---------- Local visual editor ---------- */
  /* Only active on the local preview server. The saved edits live in index.html. */
  const isLocalHost = ["127.0.0.1", "localhost", "::1"].includes(window.location.hostname);
  const editRequested = isLocalHost && new URLSearchParams(window.location.search).get("edit") === "1";

  if (isLocalHost && !editRequested) {
    const year = document.querySelector(".footer-year");
    if (year) {
      const editLink = document.createElement("a");
      editLink.href = "?edit=1";
      editLink.className = "footer-edit";
      editLink.textContent = "Edit this page";
      year.append(" · ", editLink);
    }
  }

  if (editRequested) {
    const main = document.getElementById("main");

    if (main) {
      document.body.classList.add("is-editing");
      main.setAttribute("contenteditable", "true");
      main.setAttribute("spellcheck", "true");

      const bar = document.createElement("div");
      bar.className = "editor-bar";
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", "Page editor controls");
      bar.innerHTML =
        '<div class="editor-bar-text">' +
          '<span class="editor-bar-kicker">Local draft editor</span>' +
          '<span class="editor-status" aria-live="polite">Click any text to change it. Links are paused while editing.</span>' +
        '</div>' +
        '<div class="editor-bar-actions">' +
          '<button class="editor-save" type="button">Save changes</button>' +
          '<button class="editor-exit" type="button">Exit</button>' +
        '</div>';
      document.body.appendChild(bar);

      const status = bar.querySelector(".editor-status");
      const saveButton = bar.querySelector(".editor-save");
      const exitButton = bar.querySelector(".editor-exit");

      const setBottomSpace = () => {
        document.body.style.paddingBottom = bar.getBoundingClientRect().height + 28 + "px";
      };
      setBottomSpace();
      window.addEventListener("resize", setBottomSpace);

      let dirty = false;
      let saving = false;
      let saved = false;

      main.addEventListener("input", () => {
        dirty = true;
        status.textContent = "Unsaved changes — save before leaving this page.";
      });

      // Links and buttons should not navigate or fire while the text is being edited.
      main.addEventListener(
        "click",
        (event) => {
          const target = event.target.closest("a, button");
          if (!target) return;
          event.preventDefault();
          event.stopPropagation();
        },
        true
      );

      window.addEventListener("beforeunload", (event) => {
        if (dirty && !saved) {
          event.preventDefault();
          event.returnValue = "";
        }
      });

      async function saveChanges() {
        if (saving) return;
        saving = true;
        saveButton.disabled = true;
        exitButton.disabled = true;
        status.textContent = "Saving…";

        try {
          // Keep the mailto link in step with the visible email address.
          const emailLink = main.querySelector(".contact-email");
          if (emailLink) {
            const address = emailLink.textContent.trim();
            if (address) emailLink.setAttribute("href", "mailto:" + address);
          }

          const response = await fetch("/api/save", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Editor": "1" },
            body: JSON.stringify({ html: main.innerHTML }),
          });

          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || "HTTP " + response.status);

          saved = true;
          dirty = false;
          status.textContent = "Saved. Reloading the page…";
          window.setTimeout(() => {
            window.location.href = window.location.pathname;
          }, 550);
        } catch (error) {
          saving = false;
          saveButton.disabled = false;
          exitButton.disabled = false;
          status.textContent =
            "Could not save: " + error.message + " — is the local editor server still running?";
        }
      }

      saveButton.addEventListener("click", saveChanges);
      exitButton.addEventListener("click", () => {
        dirty = false;
        window.location.href = window.location.pathname;
      });

      document.addEventListener("keydown", (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          saveChanges();
        }
      });
    }
  }

})();
