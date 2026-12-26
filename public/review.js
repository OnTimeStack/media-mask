'use strict';
function canExportVideo({ reviewed, busy, ready, editing }) {
  return reviewed === true && busy === false && ready === true && editing === false;
}
