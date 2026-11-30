import './styles.css'

const racine = document.getElementById('app')

if (racine && !racine.textContent) {
  racine.innerHTML = '<p>J-Connect</p>'
}
