// App shell: owns state, builds the tab bar from window.TABS, re-renders on change.
(function () {
  const TABS = window.TABS || [];
  const state = { portfolio: structuredClone(window.PORTFOLIO), active: TABS.length ? TABS[0].id : null };
  const tabsEl = document.getElementById('tabs');
  const viewEl = document.getElementById('view');

  function render() {
    tabsEl.innerHTML = TABS.map(t =>
      '<button class="tab' + (t.id === state.active ? ' active' : '') + '" data-tab="' + t.id + '">' + t.label + '</button>').join('');
    const tab = TABS.find(t => t.id === state.active);
    viewEl.innerHTML = tab ? tab.render(state.portfolio) : '';
  }

  tabsEl.addEventListener('click', function (e) {
    const b = e.target.closest('[data-tab]');
    if (b) { state.active = b.getAttribute('data-tab'); render(); window.scrollTo(0, 0); }
  });

  window.App = {
    state: state,
    setPortfolio: function (p) { state.portfolio = p; render(); },
    render: render,
    go: function (id) { state.active = id; render(); window.scrollTo(0, 0); }
  };
  render();
})();
