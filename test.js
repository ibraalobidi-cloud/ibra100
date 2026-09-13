const d = new Date();
const gregorian = new Intl.DateTimeFormat('ar-SA', {
    weekday: 'long',
  }).format(d);
console.log(gregorian);
