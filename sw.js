
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js');
      console.log('Service Worker ativado!', registration);
    } catch (error) {
      console.error('Erro ao ativar Service Worker:', error);
    }
  });
}

