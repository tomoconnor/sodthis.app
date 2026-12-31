import type { LevelDef } from '../sim';
import hatchback from './01-hatchback.json';
import toaster from './02-toaster.json';
import sofa from './03-sofa.json';
import cake from './04-cake.json';
import printer from './05-printer.json';
import shed from './06-shed.json';
import van from './07-van.json';
import bin from './08-bin.json';
import piano from './09-piano.json';
import engine from './10-engine.json';
import { loadLevel } from './loader';

export const LEVELS: readonly LevelDef[] = [hatchback, toaster, sofa, cake, printer, shed, van, bin, piano, engine].map(
  loadLevel,
);
