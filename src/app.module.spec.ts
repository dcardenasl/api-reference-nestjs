import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';

@Injectable()
class Dependency {
  readonly value = 'injected';
}

@Injectable()
class Consumer {
  constructor(readonly dependency: Dependency) {}
}

describe('test runner', () => {
  it('resolves constructor injection from decorator metadata', async () => {
    const module = await Test.createTestingModule({
      providers: [Consumer, Dependency],
    }).compile();

    expect(module.get(Consumer).dependency.value).toBe('injected');
  });
});
