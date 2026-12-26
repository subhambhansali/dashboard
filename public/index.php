<?php
require __DIR__ . '/../src/bootstrap.php';
$session = require_session();
page_top('Dashboard', 'app');
$json = json_encode(load_state(), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP);
?>
<header><div class="w"><div class="seg" id="ws" role="group" aria-label="Show"></div><div class="now" id="now"><span></span><b></b></div><a class="set" href="settings.php" title="Settings" aria-label="Settings"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M10.3 2.5h3.4l.5 2.7 1.8.8 2.3-1.6 2.4 2.4-1.6 2.3.7 1.7 2.7.5v3.4l-2.7.5-.7 1.8 1.6 2.3-2.4 2.4-2.3-1.6-1.8.7-.5 2.7h-3.4l-.5-2.7-1.7-.7-2.4 1.6-2.4-2.4 1.6-2.3-.7-1.8-2.7-.5v-3.4l2.7-.5.7-1.7-1.6-2.3 2.4-2.4 2.4 1.6 1.7-.8z"/></svg></a></div></header>
<nav aria-label="Sections"><div class="w" id="nav"></div></nav>
<div id="offline" role="alert" hidden><div class="w"><span id="offmsg"></span> <button data-act="retry">Try again</button></div></div>
<main class="w" id="main"></main>
<dialog id="dlg" aria-labelledby="dh"><form id="frm" novalidate></form><div class="x"><button type="button" data-act="close" aria-label="Close" title="Close">✕</button></div></dialog>
<div id="print"></div>
<div id="toast" role="status" hidden></div>
<script type="application/json" id="state" data-csrf="<?= h($session['csrf']) ?>"><?= $json ?></script>
<script src="<?= h(asset('pdf.js')) ?>"></script>
<script src="<?= h(asset('app.js')) ?>"></script>
</body></html>
