import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CommunityPostBody } from "../src/community-post-body";

test("renders ordinary Discourse markup without carrying through arbitrary attributes", () => {
  const result = renderToStaticMarkup(createElement(CommunityPostBody, {
    html: '<p><strong>Hi &amp; welcome</strong></p><blockquote>Quoted</blockquote><ul><li>Item</li></ul>'
      + '<a href="/community" target="_blank">Discussion</a><img src="/images/example.png" alt="Example">'
      + '<span style="color:red">Plain</span><script>Script marker</script>',
  }));
  assert.match(result, /<strong>Hi &amp; welcome<\/strong>/);
  assert.match(result, /<blockquote>Quoted<\/blockquote><ul><li>Item<\/li><\/ul>/);
  assert.match(result, /href="\/community" rel="noopener noreferrer"/);
  assert.match(result, /src="\/images\/example\.png" alt="Example"/);
  assert.doesNotMatch(result, /style=|Script marker/);
});
