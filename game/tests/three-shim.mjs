// Заглушка WebGLRenderer для тестов без GPU: остальной three.js — настоящий.
export * from 'three';

export class WebGLRenderer {
  constructor() {
    this.shadowMap = { enabled: false, type: 0 };
    this.domElement = null;
    this.info = { render: {} };
    this.renders = 0;
  }
  setPixelRatio() {}
  setSize() {}
  setClearColor() {}
  compile() {}
  render() {
    this.renders += 1;
  }
  dispose() {}
  getPixelRatio() {
    return 1;
  }
}
