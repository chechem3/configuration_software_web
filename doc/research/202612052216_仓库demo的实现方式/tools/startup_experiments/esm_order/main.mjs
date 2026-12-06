// ES module evaluation order: are the imported modules run before the importing file's body?
// Run: node main.mjs   (files a.mjs / b.mjs are next to it)
import './a.mjs';
import './b.mjs';
console.log('main.mjs body runs last');
