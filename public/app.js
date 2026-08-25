const form = document.querySelector('#query-form');
const query = document.querySelector('#patient-query');
const counter = document.querySelector('#counter');
const submit = document.querySelector('#submit');
const empty = document.querySelector('#empty');
const result = document.querySelector('#result');
const error = document.querySelector('#error');
const latency = document.querySelector('#latency');
query.addEventListener('input', () => { counter.textContent = `${query.value.length} / 4000`; });
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  submit.disabled = true; submit.innerHTML = 'Retrieving…'; empty.classList.add('hidden'); result.classList.add('hidden'); error.classList.add('hidden'); latency.textContent = 'PROCESSING';
  try {
    const response = await fetch('/v1/answer', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ clinic_id: document.querySelector('#clinic-id').value, patient_query: query.value }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || data.error || 'Request failed');
    document.querySelector('#response-text').textContent = data.response;
    document.querySelector('#result-clinic').textContent = `CLINIC / ${data.clinic_id}`;
    document.querySelector('#result-latency').textContent = `${data.latency_ms} MS SERVER LATENCY`;
    document.querySelector('#sources').innerHTML = data.sources.length ? data.sources.map(source => `<div class="source">${escapeHtml(source.text)}<small>${escapeHtml(source.id)} · SCORE ${source.score.toFixed(3)}</small></div>`).join('') : '<small>No matching context returned.</small>';
    result.classList.remove('hidden'); latency.textContent = 'COMPLETE';
  } catch (requestError) { error.textContent = requestError.message; error.classList.remove('hidden'); latency.textContent = 'FAILED'; }
  finally { submit.disabled = false; submit.innerHTML = 'Retrieve &amp; answer <span>↗</span>'; }
});
function escapeHtml(value) { return value.replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[character])); }
