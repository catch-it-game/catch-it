import { civics } from './civics.js';
import { english } from './english.js';

// כל מצב הוא אובייקט config אחד. המנוע (main.js) לא יודע כלום על התוכן של מצב מסוים.
export const MODES = { civics, english };
export const MODE_LIST = [civics, english];
