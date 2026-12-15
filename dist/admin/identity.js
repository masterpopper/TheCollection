'use strict';
(function (root) {
  const suffix = '@collection-admin.example.com';
  function toSellerLogin(input) {
    const username = String(input).split('@', 1)[0].trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9_-]{0,30}[a-z0-9])?$/.test(username)) return '';
    return username + suffix;
  }
  root.collectionIdentity = Object.freeze({ toSellerLogin });
})(globalThis);
