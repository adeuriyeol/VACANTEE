import { homeController } from '../controllers/HomeController.ts';
import type { TestCaseRun } from '../models/Engine2Result.ts';

export function runAllRepoTestCases(): TestCaseRun[] {
  return homeController.test().results;
}

export function getHomeControllerTestReport(): string {
  return homeController.test().plainTextReport;
}
