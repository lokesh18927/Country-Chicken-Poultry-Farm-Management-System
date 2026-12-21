import { Router } from 'express';
import { AppConfig } from '../config/env.js';
import { DatabaseClient } from '../database/client.js';
export declare function createHealthRouter(config: AppConfig, dbClient: DatabaseClient): Router;
