// Prism core + the languages the MongoDB lessons use. `javascript` is the
// primary language — the `mongosh` shell and the official drivers speak
// JavaScript, so queries, aggregations, and driver snippets are all JS.
// `json` covers documents, Extended JSON, and configuration. `bash` covers
// installation and running `mongod`/`mongosh` from a terminal. Plain `text`
// fences (shell output, diagrams, `explain()` plans) are left unhighlighted.
import Prism from 'prismjs';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-bash';
import 'prismjs/themes/prism-tomorrow.css';

export default Prism;
