// Ghi phiếu XLNL vào đúng tab. Cột "Sheet" của config_loi (1, 5…) -> tab có tên bắt đầu "01.", "05."…
// App chỉ ghi cột A–J. Cột K–N do nhân viên check điền tay: không đè; khi đổi tab thì mang theo.
const plain = (s) => String(s ?? '').replace(/^\s*E-XL-\d+\s*-\s*/i, '').trim();
export const errorName = plain;

export async function writeCase({ token, sheetId, errorLabel, row }) {
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;
  const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const call = async (path, init) => {
    const r = await fetch(base + path, { headers: h, ...init });
    if (!r.ok) throw new Error(`Google Sheets lỗi ${r.status}`);
    return r.json();
  };
  const range = (tab, a1) => `/values/${encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${a1}`)}`;

  const [cfg, meta] = await Promise.all([call(range('config_loi', 'A2:C200')), call('?fields=sheets.properties(title,sheetId)')]);
  const config = cfg.values || [];
  // So theo tên lỗi (mã có thể bị đánh lại); "Khác (điền tay)" hoặc không thấy thì vào tab 1
  const no = Number(config.find((c) => plain(c[1]) === plain(errorLabel))?.[2]) || 1;
  const tabs = meta.sheets
    .map((s) => s.properties).filter((p) => /^\d+\./.test(p.title));
  const target = tabs.find((p) => parseInt(p.title, 10) === no);
  if (!target) throw new Error(`không thấy tab bắt đầu bằng "${String(no).padStart(2, '0')}."`);

  const id = row[9];
  let found = null;
  let lastRow = 1;
  const data = await Promise.all(tabs.map((tab) => call(range(tab.title, 'A1:N'))));
  for (const [t, tab] of tabs.entries()) {
    const values = data[t].values || [];
    const at = values.findIndex((v, i) => i > 0 && v[9] === id);
    if (at > 0 && (!found || tab === target)) found = { tab, at, values: values[at] };
    if (tab === target) values.forEach((v, i) => { if (v.slice(0, 10).some((x) => x !== '')) lastRow = i + 1; });
  }
  const out = [...row];
  if (!out[3]) out[3] = found?.values[3] ?? ''; // phiếu cũ chưa có kho: giữ giá trị trên sheet

  if (found && found.tab === target) {
    await call(`${range(target.title, `A${found.at + 1}:J${found.at + 1}`)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [out] }) });
    return;
  }
  const cells = [...out, ...(found ? [10, 11, 12, 13].map((i) => found.values[i] ?? '') : [])];
  // Chèn dòng + ghi trong cùng 1 lệnh: 2 người gửi cùng lúc không đè nhau
  const requests = [
    { insertDimension: { range: { sheetId: target.sheetId, dimension: 'ROWS', startIndex: lastRow, endIndex: lastRow + 1 }, inheritFromBefore: lastRow > 1 } },
    { updateCells: {
      start: { sheetId: target.sheetId, rowIndex: lastRow, columnIndex: 0 }, fields: 'userEnteredValue',
      rows: [{ values: cells.map((v) => ({ userEnteredValue: typeof v === 'number' ? { numberValue: v } : { stringValue: String(v) } })) }],
    } },
  ];
  if (found) requests.push({ deleteDimension: { range: { sheetId: found.tab.sheetId, dimension: 'ROWS', startIndex: found.at, endIndex: found.at + 1 } } });
  await call(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests }) });
}
