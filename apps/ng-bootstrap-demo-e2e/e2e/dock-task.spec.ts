import { test, expect } from '@playwright/test';
import { dockTaskSuite } from '../../../tools/e2e-shared/dock-task-suites';

dockTaskSuite(test, expect, { path: '/enterprise/dock' });
