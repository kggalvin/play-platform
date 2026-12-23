// The original games keep their private audio and control channels.
// The three-letter peer code belongs to one game instance.
const games = new Set(['graphogram', 'sherlock-hmmms', 'sticky-fingers']);
const validCode = code => typeof code === 'string' && /^[A-Z]{3}$/.test(code);
const active = new WeakMap();
const seatMarker = 'game-deck.sherlock.guest';

export function launch(iframe, {
  game, host, name, gameCode, onReady, onExit, onError, onEntered, onInvite, onClosed, relay,
}) {
  active.get(iframe)?.();
  const graph = game === 'graphogram';
  const sherlock = game === 'sherlock-hmmms';
  const controller = new AbortController();
  const { signal } = controller;
  const visibility = iframe.style.visibility;
  let observer, timer, entered = false, resuming = false;

  function cleanup() {
    if (signal.aborted) return;
    controller.abort();
    clearTimeout(timer);
    observer?.disconnect();
    active.delete(iframe);
    iframe.style.visibility = visibility;
    // All three original games release their own tracks and peers on pagehide.
    iframe.removeAttribute('src');
  }

  function finish(message, remote = false) {
    if (signal.aborted) return;
    cleanup();
    if (remote && entered && !host && onClosed) onClosed(message);
    else if (message) onError(message);
    else onExit();
  }

  function enter(code) {
    if (signal.aborted || entered) return;
    if (!validCode(code) || (!host && code !== gameCode)) return finish('Invalid game invitation.');
    entered = true;
    clearTimeout(timer);
    if (sherlock && !host) {
      try { sessionStorage.setItem(seatMarker, code + ':' + name); } catch {}
    }
    if (host) onReady(code);
    if (!signal.aborted) onEntered();
  }

  function bind(doc) {
    if(relay)doc.defaultView.deckRelay=relay
    const find = selector => doc.querySelector(selector);
    const watch = (check, ...selectors) => {
      observer = new MutationObserver(check);
      for (const selector of selectors) {
        observer.observe(find(selector), {
          childList: true, attributeFilter: ['hidden', 'open', 'data-state'],
        });
      }
      check();
    };
    const intercept = (event, selector, callback) => {
      if (!event.target.closest(selector)) return false;
      event.preventDefault();
      event.stopImmediatePropagation();
      callback();
      return true;
    };
    const exit = () => finish();
    const deckLink = 'a[href="../playtest/"]';
    const capture = { capture: true, signal };
    doc.addEventListener('auxclick', e => intercept(e, deckLink, exit), capture);
    doc.addEventListener('click', e => {
      if (intercept(e, deckLink, exit)) return;
      if (graph) {
        // The original's reset and Join dialog dismissal reload the public room.
        if (intercept(e, '[data-do=reset],[data-do=go],[data-do=change],[data-do=solo],[data-do=exit]', exit)) return;
        if (!entered && intercept(e, '#panel [data-do=close]', exit)) return;
      }
      if (sherlock && !entered && intercept(e, '#sheet [data-do=close]', exit)) return;
      intercept(e, '#copy,[data-do=invite],[data-do=rooms],[data-do=invitePerson],[data-do=copy],[data-do=copyInvite]', onInvite);
    }, capture);
    doc.addEventListener('cancel', e => {
      if (!entered) intercept(e, '#panel,#sheet', exit);
    }, capture);

    if (graph) {
      const code = find('#roomCode');
      code.style.display = 'none';
      if (host) {
        // Publishing continues after the private invitation dialog is closed.
        find('#panel').close();
      } else {
        find('#joinCode').closest('label').style.display = 'none';
        find('#admission').requestSubmit();
      }
      watch(() => {
        if (find('#panel[open] #inside > [data-do=reset]')) return finish('The room has closed.', true);
        if (entered) return;
        if (find('#dialogError').textContent) return finish('Could not join Graphogram. Check the room with your host.');
        if (!code.hidden && validCode(code.textContent) && (host || !find('#panel').open)) enter(code.textContent);
      }, '#roomCode', '#panel', '#inside', '#dialogError');
    } else if (sherlock) {
      const studio = find('#studio');
      const code = find('#code');
      code.style.display = 'none';
      if (host) {
        // Keep the original stand-in picker without opening its native QR tab.
        const button = doc.createElement('button');
        button.type = 'button';
        button.dataset.do = 'inviteAI';
        button.textContent = '+ AI';
        code.after(button);
        find('[data-do=host]').click();
      } else if (!resuming) {
        find('#room').closest('label').style.display = 'none';
      }
      if (!resuming) {
        find('#name').value = name;
        find('#signin').requestSubmit();
      }
      watch(() => {
        if (entered) {
          if (studio.hidden) {
            try { sessionStorage.removeItem(seatMarker); } catch {}
            finish(null, true);
          }
          return;
        }
        if (resuming && studio.hidden && !find('#toast').hidden) {
          try { sessionStorage.removeItem(seatMarker); } catch {}
          return finish('Could not reopen your seat. Try again to join the room.');
        }
        if (!resuming && find('#err')?.textContent) return finish(find('#err').textContent);
        if (studio.hidden) return;
        const state = find('#network').dataset.state;
        if (host && state === 'offline') return finish('Sherlock could not open remote invitations.');
        if (!host || state === 'open') enter(code.textContent.trim());
      }, '#studio', '#network', resuming ? '#toast' : '#err');
    } else {
      const copy = find('#copy');
      const status = find('#status');
      if (host) find('#host').click();
      else find('#joinForm').requestSubmit();
      watch(() => {
        if (find('#leave').hidden) return finish(entered ? null : status.textContent, true);
        // A guest arrives with the hash already set. Only the host-approved
        // roster populates Copy, even when the eighth seat hides the button.
        const code = doc.location.hash.slice(1);
        if (!validCode(code) || !copy.textContent) return;
        // Sticky writes a relative hash against its <base> on each roster update.
        if (doc.location.pathname !== path) doc.defaultView.history.replaceState(null, '', path + '#' + code);
        if (copy.textContent !== 'Invite') copy.textContent = 'Invite';
        const suffix = ' · ' + code;
        if (status.textContent.endsWith(suffix)) {
          status.textContent = status.textContent.slice(0, -suffix.length);
        }
        enter(code);
      }, '#copy', '#status', '#leave');
    }
  }

  active.set(iframe, cleanup);
  if (!games.has(game) || typeof host !== 'boolean' || (!host && !validCode(gameCode))) {
    queueMicrotask(() => finish('A valid game invitation is required.'));
    return cleanup;
  }
  const path = '/original/playtest/' + game + '.html';
  if (sherlock) {
    // A reload must resume the same seat, since a new Join would collide with
    // the player's name. Leave all seat credentials to Sherlock itself.
    try {
      resuming = !host && sessionStorage.getItem(seatMarker) === gameCode + ':' + name;
      if (host) {
        sessionStorage.removeItem(seatMarker);
        sessionStorage.removeItem('sherlock-pages-seat-v1:' + path + ':murder');
      }
    } catch {}
    // Sherlock awaits AudioContext.resume() before it connects. A direct
    // reload has no user gesture. The portal's retry button supplies one.
    if (!resuming && navigator.userActivation?.hasBeenActive === false) {
      queueMicrotask(() => finish('Tap Try again to start Sherlock with sound.'));
      return cleanup;
    }
  }
  const url = new URL(path, location.origin);
  if (graph) url.search = host ? '?private' : '?enter';
  if (!host && !resuming) url.hash = (graph || sherlock ? 'join=' : '') + gameCode;

  iframe.style.visibility = 'hidden';
  iframe.addEventListener('load', () => {
    const doc = iframe.contentDocument;
    if (doc?.URL === 'about:blank') return;
    if (!doc || doc.location.origin !== location.origin || doc.location.pathname !== path || observer) {
      return finish('The game page is unavailable.');
    }
    try {
      bind(doc);
      iframe.style.visibility = visibility;
    } catch {
      finish('Could not start the game. Return to Game Deck and try again.');
    }
  }, { signal });
  timer = setTimeout(() => finish('The game took too long to connect. Please try again.'), 45_000);
  iframe.src = url.href;
  return cleanup;
}
