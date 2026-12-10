import { test, expect } from '@playwright/test';
import { breadcrumbSuite } from '../../../tools/e2e-shared/breadcrumb-suites';

breadcrumbSuite(test, expect, { path: '/basic/breadcrumb' });
