import * as fs from 'fs/promises';
import * as path from 'path';
import { Config } from '../types';

const CYRUS_CONFIG_PATH = path.join(process.env.HOME || '/home/romancircus', '.cyrus/config.json');
const LOCAL_CONFIG_PATH = path.join(process.cwd(), 'config/default.json');

export async function loadConfig(): Promise<Config> {
  try {
    const configPath = CYRUS_CONFIG_PATH;
    const content = await fs.readFile(configPath, 'utf-8');
    return JSON.parse(content);
  } catch (error: unknown) {
    const fallbackPath = LOCAL_CONFIG_PATH;
    const content = await fs.readFile(fallbackPath, 'utf-8');
    return JSON.parse(content);
  }
}

export async function reloadConfig(): Promise<Config> {
  const config = await loadConfig();
  return config;
}