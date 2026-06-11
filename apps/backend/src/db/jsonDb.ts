import { promises as fs } from 'fs';
import * as path from 'path';
import { Decision } from '@ahp-dashboard/shared';

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'decisions.json');

/**
 * Ensures that the data directory and the JSON database file exist.
 */
async function ensureDbExists() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    try {
      await fs.access(DATA_FILE);
    } catch {
      // File does not exist, initialize it with an empty array
      await fs.writeFile(DATA_FILE, JSON.stringify([], null, 2), 'utf-8');
    }
  } catch (error) {
    console.error('Error ensuring database directory/file exists:', error);
  }
}

/**
 * Reads all decisions from the JSON file.
 */
export async function readDecisions(): Promise<Decision[]> {
  await ensureDbExists();
  try {
    const content = await fs.readFile(DATA_FILE, 'utf-8');
    return JSON.parse(content) as Decision[];
  } catch (error) {
    console.error('Error reading decisions from file:', error);
    return [];
  }
}

/**
 * Writes all decisions back to the JSON file.
 */
export async function writeDecisions(decisions: Decision[]): Promise<void> {
  await ensureDbExists();
  try {
    await fs.writeFile(DATA_FILE, JSON.stringify(decisions, null, 2), 'utf-8');
  } catch (error) {
    console.error('Error writing decisions to file:', error);
  }
}

/**
 * Finds a specific decision by ID.
 */
export async function getDecision(id: string): Promise<Decision | null> {
  const decisions = await readDecisions();
  return decisions.find(d => d.id === id) || null;
}

/**
 * Saves a decision (inserts if new, updates if existing).
 */
export async function saveDecision(decision: Decision): Promise<void> {
  const decisions = await readDecisions();
  const index = decisions.findIndex(d => d.id === decision.id);
  
  const updatedDecision = {
    ...decision,
    updatedAt: new Date().toISOString(),
  };

  if (index >= 0) {
    decisions[index] = updatedDecision;
  } else {
    decisions.push(updatedDecision);
  }

  await writeDecisions(decisions);
}

/**
 * Deletes a decision by ID.
 */
export async function deleteDecision(id: string): Promise<boolean> {
  const decisions = await readDecisions();
  const initialLength = decisions.length;
  const filtered = decisions.filter(d => d.id !== id);
  
  if (filtered.length < initialLength) {
    await writeDecisions(filtered);
    return true;
  }
  return false;
}
