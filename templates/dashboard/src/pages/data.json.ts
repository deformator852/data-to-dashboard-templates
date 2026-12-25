import data from '../data/data.json';

// Published as a separate file, so that a large table does not slow down the first paint.
export const GET = () => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
