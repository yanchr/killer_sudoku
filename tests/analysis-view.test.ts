import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Analysis } from '../src/components/Analysis';
import { newAttempt } from '../src/game';
import { DEFAULT_SETTINGS, type Puzzle } from '../src/types';
import puzzles from '../src/data/puzzles.json';

function renderMetric(metric: 'time' | 'mistakes') {
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key==='killer-analysis-metric'?metric:null}});
  try {
    const history=[0,2].map(mistakes=>({...newAttempt(puzzles[0] as Puzzle,DEFAULT_SETTINGS),status:'completed' as const,elapsedMs:90000,mistakes}));
    return renderToStaticMarkup(createElement(Analysis,{history,onCycleStrategy:()=>{}}));
  } finally {
    if(original)Object.defineProperty(globalThis,'localStorage',original);
    else Reflect.deleteProperty(globalThis,'localStorage');
  }
}

test('time mode labels both the chart and summary with time units',()=>{
  const html=renderMetric('time');
  assert.ok(html.includes('Time distribution'));
  assert.ok(html.includes('Solve time (minutes)'));
  assert.ok(html.includes('Times shown as minutes : seconds'));
  assert.ok(html.includes('<td>01:30</td>'));
  assert.ok(html.includes('Show mistakes in chart and summary'));
});

test('mistake mode labels both the chart and summary with counts',()=>{
  const html=renderMetric('mistakes');
  assert.ok(html.includes('Mistake distribution'));
  assert.ok(html.includes('Number of mistakes'));
  assert.ok(html.includes('averages and SD may be fractional'));
  assert.ok(html.includes('<td>1.41</td>'));
  assert.ok(!html.includes('<td>01:30</td>'));
  assert.ok(html.includes('Show solve time in chart and summary'));
  assert.ok(html.includes('Tap to switch to Marking first.'));
});
