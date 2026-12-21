import { test, expect } from '@playwright/test';
import { fileUploadSuite } from '../../../tools/e2e-shared/file-upload-suites';

fileUploadSuite(test, expect, { path: '/advanced/file-upload' });
