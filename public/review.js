'use strict';
// Only an explicit review of the current masked selection permits a download.
function canExportMedia({ reviewed, busy, ready, editing, masked }) {
  return (
    reviewed === true && busy === false && ready === true && editing === false && masked === true
  );
}
