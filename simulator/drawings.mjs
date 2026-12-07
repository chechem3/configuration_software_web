/**
 * 图纸 API —— 挂在模拟器的 HTTP 服务上：浏览器里的编辑器把组态图纸存到"工控机"、读回来、删掉。
 *
 *   GET    /drawings         图纸列表（信封，不含 data）
 *   GET    /drawings/<id>    取一张图纸（完整信封）
 *   PUT    /drawings/<id>    保存一张图纸，请求体是完整信封。校验不过 400（响应里带出错字段），覆盖内置页 403
 *   DELETE /drawings/<id>    删除一张图纸，内置页 403
 *
 * 图纸以 JSON 文件存在仓库根目录的 drawings/ 下，文件名就是 id（不进 git）。
 *
 * 信封 DrawingEnvelope：{ id, name, kind: 'desktop' | 'mobile', data, updatedAt }
 *   data     引擎的图纸格式（pens、datasources…）。这里只认它是带 pens 数组的对象，不逐个校验图元。
 *   id       用户图纸 u_<6位随机>_<base36时间戳>，由浏览器生成，创建后不变，改名不改 id；
 *            内置页 builtin:<view> 是代码模板页，不落盘，不能覆盖也不能删除。
 *   updatedAt 保存时由这里写入（ISO 时间）。
 *
 * 一期单人不加锁：两个人同时保存同一张图纸，以后写的为准；同一个请求重复发，结果相同（幂等）。
 * 工控场景里一次只有一个人编辑，这样够用；要支持多人同时编辑，得另加版本号或锁。
 *
 * 页面（8080 端口）和这个接口（8765 端口）不同源，所以响应都带 CORS 头，并应答浏览器的预检请求。
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../drawings/', import.meta.url));
const PREFIX = '/drawings';
/** 用户图纸的 id：u_ 开头，后面是字母、数字、-、_。既是文件名，也就排除了路径分隔符和 .. */
const USER_ID = /^u_[A-Za-z0-9_-]{1,64}$/;
const MAX_BODY = 5 * 1024 * 1024; // 一张图纸几十 KB，超过 5 MB 多半是请求发错了（回 413）
const HARD_CAP = 64 * 1024 * 1024; // 到这个量级就不是编辑器发出来的了：不读完，直接断开

const fileOf = (id) => path.join(DIR, `${id}.json`);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ---------------------------------------------------------------- 存储

/** 读一张图纸；不存在返回 null。文件读得出来但不是合法 JSON 时抛错，由调用方决定怎么处理 */
async function readOne(id) {
  let text;
  try {
    text = await fs.readFile(fileOf(id), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  return JSON.parse(text);
}

/** 写一张图纸：先写临时文件再改名，断电或进程被杀时不会留下写了一半的文件 */
async function writeOne(envelope) {
  await fs.mkdir(DIR, { recursive: true });
  const tmp = `${fileOf(envelope.id)}.${process.pid}.tmp`;
  try {
    await fs.writeFile(tmp, JSON.stringify(envelope, null, 2));
    await fs.rename(tmp, fileOf(envelope.id));
  } catch (e) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}

/** 列出所有图纸（不含 data），最近保存的排在前面 */
async function listAll() {
  let names;
  try {
    names = await fs.readdir(DIR);
  } catch (e) {
    if (e.code === 'ENOENT') return []; // 还没保存过图纸
    throw e;
  }
  const out = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    let env = null;
    try {
      env = await readOne(name.slice(0, -'.json'.length));
    } catch {
      // 坏文件：在控制台提一句，跳过它，不让一张坏图纸拖垮整个列表
      console.warn(`[drawings] 跳过读不出来的图纸文件：${name}`);
    }
    if (isObject(env) && typeof env.id === 'string') {
      out.push({ id: env.id, name: env.name, kind: env.kind, updatedAt: env.updatedAt });
    }
  }
  return out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

// ---------------------------------------------------------------- 校验

/** 校验信封。通过返回 { envelope }（updatedAt 盖成现在），不通过返回 { status, error, field } */
function validate(body, id) {
  if (!isObject(body)) return { status: 400, error: '请求体必须是一个 JSON 对象（图纸信封）', field: 'body' };
  if (body.id !== id) return { status: 400, error: '信封里的 id 与地址里的不一致', field: 'id' };
  if (typeof body.name !== 'string' || !body.name.trim()) return { status: 400, error: '图纸缺少名称', field: 'name' };
  if (body.kind !== 'desktop' && body.kind !== 'mobile') return { status: 400, error: "kind 只能是 'desktop' 或 'mobile'", field: 'kind' };
  if (!isObject(body.data)) return { status: 400, error: '信封缺少图纸数据 data', field: 'data' };
  if (!Array.isArray(body.data.pens)) return { status: 400, error: '图纸数据缺少 pens 数组', field: 'data.pens' };
  if (!body.data.pens.every(isObject)) return { status: 400, error: 'pens 里每一项都必须是图元对象', field: 'data.pens' };
  return { envelope: { id, name: body.name, kind: body.kind, data: body.data, updatedAt: new Date().toISOString() } };
}

// ---------------------------------------------------------------- HTTP

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function reply(res, status, body, extra = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS, ...extra });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

/**
 * 读请求体，返回字符串；超过 MAX_BODY 返回 'tooLarge'（此时已经回了 413）。
 * 超限后仍然把请求体读完再应答：对方还在上传时就断开连接，它读到的会是"连接被重置"而不是 413。
 */
function readBody(req, res) {
  // 明显不是编辑器能发出来的大小（Content-Length 不可信，只当粗筛）：直接断开，不陪它读完
  if (Number(req.headers['content-length']) > HARD_CAP) {
    req.destroy();
    return Promise.resolve('tooLarge');
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (c) => {
      if (tooLarge) return; // 超限之后只丢不存
      size += c.length;
      if (size > MAX_BODY) {
        tooLarge = true;
        chunks.length = 0;
      } else {
        chunks.push(c);
      }
    });
    req.on('end', () => {
      if (tooLarge) {
        reply(res, 413, { error: `请求体超过 ${MAX_BODY / 1024 / 1024} MB`, field: 'body' });
        resolve('tooLarge');
      } else {
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * 处理 /drawings 下的请求。路径不归这里管的返回 false，交给调用方。
 * 永远先回响应再返回 true，所以调用方只需要 `if (await handleDrawings(req, res)) return;`
 */
export async function handleDrawings(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== PREFIX && !url.pathname.startsWith(PREFIX + '/')) return false;
  try {
    if (req.method === 'OPTIONS') {
      reply(res, 204);
      return true;
    }

    if (url.pathname === PREFIX) {
      if (req.method === 'GET') {
        reply(res, 200, await listAll());
      } else {
        reply(res, 405, { error: `不支持的方法 ${req.method}` }, { Allow: 'GET' });
      }
      return true;
    }

    let id;
    try {
      id = decodeURIComponent(url.pathname.slice(PREFIX.length + 1));
    } catch {
      reply(res, 400, { error: '图纸 id 不是合法的地址编码', field: 'id' });
      return true;
    }

    if (req.method === 'GET') {
      // 内置页是代码模板，不在图纸库里；id 不合规的图纸不可能存在。两种都按"不存在"回答
      const env = USER_ID.test(id) ? await readOne(id) : null;
      reply(res, env ? 200 : 404, env ?? { error: '图纸不存在' });
      return true;
    }

    if (id.startsWith('builtin:')) {
      reply(res, 403, { error: '内置页是代码模板，不能覆盖或删除；要改请先复制成新图纸', field: 'id' });
      return true;
    }
    if (!USER_ID.test(id)) {
      reply(res, 400, { error: '图纸 id 只能是 u_ 开头的字母、数字、- 和 _', field: 'id' });
      return true;
    }

    if (req.method === 'PUT') {
      const raw = await readBody(req, res);
      if (raw === 'tooLarge') return true;
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        reply(res, 400, { error: '请求体不是合法的 JSON', field: 'body' });
        return true;
      }
      const v = validate(body, id);
      if (!v.envelope) {
        reply(res, v.status, { error: v.error, field: v.field });
        return true;
      }
      await writeOne(v.envelope);
      reply(res, 200, v.envelope);
      return true;
    }

    if (req.method === 'DELETE') {
      try {
        await fs.rm(fileOf(id));
        reply(res, 200, { ok: true });
      } catch (e) {
        if (e.code === 'ENOENT') {
          reply(res, 404, { error: '图纸不存在' });
        } else {
          throw e;
        }
      }
      return true;
    }

    reply(res, 405, { error: `不支持的方法 ${req.method}` }, { Allow: 'GET, PUT, DELETE' });
    return true;
  } catch (e) {
    console.error('[drawings] 接口出错：', e);
    reply(res, 500, { error: `图纸接口出错：${e.message}` });
    return true;
  }
}
