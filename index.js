const express = require('express');
const app = express();
const port = process.env.PORT || 3000;

app.get('/', (req, res) => {
	res.json({ status: 'ok', message: 'Servidor Node.js corriendo' });
});

app.listen(port, () => {
	console.log(`Servidor escuchando en http://localhost:${port}`);
});
