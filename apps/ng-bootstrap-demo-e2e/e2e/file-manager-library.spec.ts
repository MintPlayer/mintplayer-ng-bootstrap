import { test, expect } from '@playwright/test';
import { fileManagerLibrarySuite } from '../../../tools/e2e-shared/file-manager-suites';

fileManagerLibrarySuite(test, expect, { path: '/enterprise/file-manager' });
