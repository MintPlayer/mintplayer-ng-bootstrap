import { test, expect } from '@playwright/test';
import { codeSnippetSuite } from '../../../tools/e2e-shared/code-snippet-suites';

codeSnippetSuite(test, expect, { toastPath: '/overlays/toast' });
